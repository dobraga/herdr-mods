# Plan: Answer a waiting agent's question from the Dashboard

Status: draft, waiting for approval.

## Goal

A Claude Code agent waiting on a permission dialog or numbered question shows, in its Dashboard thread, the question and one button per option; a click answers. Enter in the message box sends a free-text answer. Other sends work as today.

## Approach

The screen already read is parsed for a dialog with dg-inbox's parser, copied in. Each option becomes a button that presses its number. Before pressing, the screen is read again: if the question changed, nothing is pressed.

```mermaid
flowchart LR
  B["Option button / Enter in the box"] --> R["Read the screen again"] --> S{"Same question?"}
  S -- no --> E["Error: nothing pressed"]
  S -- "yes, option" --> K["hc keys: its number"]
  S -- "yes, text" --> X["hc keys esc, then hc send --force"]
```

- The existing message box is the "Other" field. A second box was rejected: the view can only make one at start.
- Options are pressed by number, as dg-inbox does for Claude Code. Arrows plus Enter were rejected: they depend on the cursor row.
- The parser is copied from dg-inbox, not imported: mods do not import each other.
- Only Claude Code agents get buttons. Others keep today's "answer it in its terminal" line.
- Checkbox lists, and lists numbered past 9, keep the old line too.

## Steps

- T1 Dialog parser, answer helper, buttons, tests, docs; relax one old check

## Tests

- V1 Parser and answer tests pass on screen fixtures; no test runs hc.
- V2 Herdr's mod check passes; the view parses dialogs, draws option buttons, and only the answer helper forces a send.
- V3 Other open plans' Dashboard checks still pass; the old "never forced" check now covers the view and the parser.
- V4 README and RECIPE describe the buttons, the free-text answer and the programs it runs.
- Manual: a permission dialog shows Yes / Yes always / No buttons; a click answers it.
- Manual: a numbered question shows one button per option; a click answers it.
- Manual: Enter in the box over a dialog leaves it, then sends the text.
- Manual: a question that changed in the terminal makes a click press nothing, with an error.
- Manual: a message to an agent that is not waiting is sent as before.

## Risks

- A click approves a command without opening its terminal. That is the feature; the read-again guard stops a click from answering a newer dialog.
- The permission dialog fixture is older Claude Code output from dg-inbox. A newer layout may parse differently; manual step 1 checks it.

## Open questions

- Gate: plan-dashboard-screen-markdown (a parallel draft) edits the same parser, tests and RECIPE, and a check of it requires the view unchanged. Run it first (recommended), or this one first and then update that check?
- Free text over a numbered question: press Esc, then send the text as a message (what dg-inbox ships), or pick its "Type something" row and type there, which keeps the answer on that question but is untested? Default: Esc, then the text.
- Add a Cancel (Esc) button? Default: no. The box or the terminal covers it.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; Dashboard = the `dg-dashboard` mod; `hc` = Herdr's CLI (`hc read --lines N <t>` prints the screen plus N history lines; `hc keys <t> <keys...>` presses named keys such as `1`, `esc`, `enter`; `hc send <t> -- <text>` pastes text and presses Enter, refusing a blocked agent unless `--force`); blocked = `AgentInfo.status === "blocked"`, an agent waiting on a dialog; dialog = a Claude Code permission dialog or AskUserQuestion list at the bottom of the screen, with options numbered 1..n; option = `{n, label}` of a dialog; dialog key = the question and the option labels joined, which identifies a dialog; answer block = the new thread area holding the question and option buttons; composer = the Dashboard's one message box (`this.input`) and its Send button; live entry = the per-card object in `this.live` of `main.js`; dg-inbox = the Inbox mod, whose `asks.js` holds the original `parseDialog` and `answerPlan`; `herdr-app check <dir>` = Herdr's mod validator; `verify_plan.py` = plan-tasks' check runner; plan-dashboard-chat-ui, plan-dashboard-v2, plan-gallery-marketing, plan-rail-git-tabs, plan-dashboard-screen-markdown = open plans in `docs/tasks/`.

## Scope

Repo `C:\Users\dougl\src\herdr-mods`, branch `main`. Commit on `main` as recent history does, one commit for T1. Only `dg-dashboard` and one check line of plan-dashboard-chat-ui change.

- `dg-dashboard/mods/dg-dashboard/chat.js:1-2` (header comment), and a new `parseDialog` appended after `:79`. Behaviour change: no (addition).
- `dg-dashboard/mods/dg-dashboard/cards.js:1-3` (header comment), a new import line at the top, and `CHANGED`, `answerArgs`, `answerDialog` added after `:37`. Behaviour change: no (addition).
- `dg-dashboard/mods/dg-dashboard/main.js:1-5` (header comment), `:19-23` (imports), `:167-186` (`send` branches to the answer helper over a dialog; new `answer` method after it), `:229-247` (`readScreen` also stores `l.dialog`), `:419-420` (banner), a new answer block between `:459` and `:461`, `:469-473` (thread children). Behaviour change: yes.
- `dg-dashboard/tests/chat.test.mjs`: import at `:3`, three cases appended after `:61`. `dg-dashboard/tests/cards.test.mjs`: import at `:3-6`, four cases appended at the end. New fixtures `dg-dashboard/tests/fixture-askuserquestion.txt` and `fixture-multiselect.txt` (byte copies of dg-inbox's), and `fixture-permission.txt` (the text of `dg-inbox/tests/inbox.test.mjs:8-21`). Behaviour change: no.
- Docs (behaviour change: no): `dg-dashboard/README.md:14`, `:52`, `:60`; `dg-dashboard/RECIPE.md:3`, `:19-21`, `:34`, a new D10 bullet after `:43`, `:52-53`, `:59`, `:67`, a new Watch out bullet after `:71`.
- `docs/tasks/plan-dashboard-chat-ui.md:90` (the last clause of `V2`) and one line under `## As built` (`:270`). Behaviour change: no.
- Not touched: `live.js`, `look.js`, `exec-limit.js`, `mod.json`, `tests/live.test.mjs`, dg-inbox.

Prerequisites: HEAD `2d8dbf3` (`git rev-parse --short HEAD`, 2026-12-12). `git status --short` is empty, so every owned path is clean. Tools: `bun` 1.4.5, `herdr-app`, `rg` 16.0.0, `awk`, `cmp`, Git Bash, `python3` 3.12.12; `hc` for the manual steps. Baseline (planner run, 2026-12-12, at `2d8dbf3`): `bun test dg-dashboard/tests` gave 31 pass, 0 fail, and `herdr-app check dg-dashboard/mods/dg-dashboard` gave "check passed". Open plans that name owned paths: plan-dashboard-chat-ui: its `V1` pins test names in both test files and no `herdr`/`gpui` import in `chat.js`/`cards.js`; its `V2` pins one `InputState.new(`, `WAITING`, `sendMessage(`, `hc(sendArgs(` in `main.js` and forbids `"--force"` in `main.js`, `cards.js`, `chat.js`; its `V4` pins `Agent is waiting for you`, `page tab` and `ctrl-space 6` in the README; all three pass at `2d8dbf3`, and T1 narrows the `--force` clause of `V2` (D7). plan-dashboard-v2: its `V5` and `V10` pin test names, `main.js` strings and RECIPE's `tasks.runs`/`dashboard.json`; both pass at `2d8dbf3`. plan-gallery-marketing: its `V2` pins the README shape (line 3, 3-6 Highlights bullets `- **…** `); it passes at `2d8dbf3`. plan-rail-git-tabs (draft): its T5 owns `dg-dashboard/README.md` and `RECIPE.md`; its `V5` pins `page tab` and `ctrl-space 6` in the README (T1 keeps both) but already fails at `2d8dbf3` (planner run) for reasons outside this plan, so V3 does not run it. plan-dashboard-screen-markdown (draft, untracked, written by a parallel session on 2026-12-12): its T1 owns `chat.js`, `chat.test.mjs` and `RECIPE.md`; its `V3` requires no `import` line in `chat.js` (T1 adds none there) and `git diff --quiet 2d8dbf3 -- main.js cards.js`, which T1 breaks; its `V4` pins `screenMarkdown`, `raw screen text`, `JSONL` and the chat-ui words in RECIPE, and forbids `so a bubble approximates the answer`. The Gate decides the order. If that plan lands first, T1 starts from its commit, keeps its RECIPE text, and appends after `chat.js`'s last export (the line numbers in this Scope are as at `2d8dbf3`). V3 runs only its `V2` (`bun test dg-dashboard/tests`), which holds in either order.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Dialog parser, answer helper, answer block, tests, docs; narrow plan-dashboard-chat-ui V2 | medium | mid | Modify `dg-dashboard/mods/dg-dashboard/chat.js`; Modify `dg-dashboard/mods/dg-dashboard/cards.js`; Modify `dg-dashboard/mods/dg-dashboard/main.js`; Modify `dg-dashboard/tests/chat.test.mjs`; Modify `dg-dashboard/tests/cards.test.mjs`; Create `dg-dashboard/tests/fixture-askuserquestion.txt`; Create `dg-dashboard/tests/fixture-multiselect.txt`; Create `dg-dashboard/tests/fixture-permission.txt`; Modify `dg-dashboard/README.md`; Modify `dg-dashboard/RECIPE.md`; Modify `docs/tasks/plan-dashboard-chat-ui.md` | - | 1 | V1, V2, V3, V4 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-dashboard-answer-blocked.md` | T1 | 2 | `python3 -I C:\Users\dougl\.claude\skills\plan-tasks/verify_plan.py docs/tasks/plan-dashboard-answer-blocked.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: T=dg-dashboard/tests; D=dg-dashboard/mods/dg-dashboard; bun test $T && rg -qF 'test("parseDialog: a permission dialog gives its question and three numbered options' $T/chat.test.mjs && rg -qF 'test("parseDialog: the real AskUserQuestion screen drops the Type something row and keeps each number' $T/chat.test.mjs && rg -qF 'test("parseDialog: a checkbox list, a prose list above the input box and a blank screen give null' $T/chat.test.mjs && rg -qF 'test("answerArgs: an option is its number key; free text is esc, then send --force with the text after --' $T/cards.test.mjs && rg -qF 'test("answerDialog: reads the screen again and presses only when the same dialog is up' $T/cards.test.mjs && rg -qF 'test("answerDialog: free text presses esc, waits 500 ms, then sends forced' $T/cards.test.mjs && rg -qF 'test("answerDialog: a failed press is its error; a null address is No agent; blank text sends nothing' $T/cards.test.mjs && cmp dg-inbox/tests/fixture-askuserquestion.txt $T/fixture-askuserquestion.txt && cmp dg-inbox/tests/fixture-multiselect.txt $T/fixture-multiselect.txt && rg -qF 'Do you want to proceed?' $T/fixture-permission.txt && rg -qF '3. No, and tell Claude what to do differently (esc)' $T/fixture-permission.txt && ! rg -q 'from "(herdr|gpui-kit|gpui-base)"' $D/chat.js $D/cards.js
V2: D=dg-dashboard/mods/dg-dashboard; herdr-app check $D 2>&1 | grep -q 'check passed' && test "$(rg -c 'InputState\.new\(' $D/main.js)" = 1 && for f in 'parseDialog(r.stdout)' 'answerDialog(' 'app === "claude-code"' 'dash-opt-' 'answer it in its terminal' 'sendMessage(' 'hc(sendArgs(' '(ms) => cx.sleep(ms)' 'WAITING'; do rg -qF "$f" $D/main.js || exit 1; done && rg -qF 'import { parseDialog } from "./chat.js";' $D/cards.js && rg -qF '"--force"' $D/cards.js && ! rg -qF '"--force"' $D/main.js $D/chat.js && ! rg -qF 'nothing here forces it' $D/main.js
V3: for p in plan-dashboard-chat-ui:V1 plan-dashboard-chat-ui:V2 plan-dashboard-chat-ui:V4 plan-dashboard-v2:V5 plan-dashboard-v2:V10 plan-gallery-marketing:V2 plan-dashboard-screen-markdown:V2; do f=docs/tasks/${p%%:*}.md; id=${p#*:}; test -f $f || continue; l=$(awk '/^.{3}verify/{f=1;next}/^.{3}$/{f=0}f' $f | rg "^$id: "); test -n "$l" || exit 1; bash -c "${l#*: }" >/dev/null 2>&1 </dev/null || { echo "pin failed: $p"; exit 1; }; done && U=docs/tasks/plan-dashboard-chat-ui.md && { test ! -f $U || { rg -qF "! rg -qF '\"--force\"' \$D/main.js \$D/chat.js" $U && ! rg -qF "'\"--force\"' \$D/main.js \$D/cards.js" $U && rg -qF 'plan-dashboard-answer-blocked' $U; }; }
V4: R=dg-dashboard/README.md; C=dg-dashboard/RECIPE.md; for w in 'hc keys' 'send --force' 'Agent is waiting for you' 'The question changed'; do rg -qF "$w" $R || exit 1; done && for w in parseDialog answerDialog answerArgs CHANGED 'fixture-permission.txt' 'D10'; do rg -qF "$w" $C || exit 1; done && rg -q '^- \*\*Runs programs\*\*.*hc keys .*send --force' $C
```

The session runs each check with `bash -c` from the repo root (Git Bash on this machine). V3 skips a plan that has been archived since; it runs plan-dashboard-chat-ui's `V2` as T1 amended it.

## Decisions

1. **D1 Parser (`parseDialog(screen)`, pure, appended to `chat.js`).** It is a trimmed copy of `dg-inbox/mods/dg-inbox/asks.js:5-9` and `:23-62`, `:76`. It keeps the same `tail`, `clean`, `RULE` and `OPTION` regexes, renamed `DIALOG_RULE` and `OPTION` so they do not clash with `chat.js`'s `RULE`. It also keeps the same rules:
   - only the last 45 lines count;
   - a `│`/`┃` box edge is stripped;
   - the walk up from the last option line covers options, indented descriptions and gaps;
   - options must run 1..n in order;
   - there must be at least 2 options;
   - it is live only when an option line has the `❯ › ▶ >` cursor or a footer below matches `Esc to|Enter to|to select|to navigate|to cancel`;
   - the question is the last of up to 6 context lines above that ends in `?` or starts with `Do you|Allow|Would you`, else the last context line, else `"Waiting for your choice"`; the tab bar is skipped.

   It drops dg-inbox's `kind`, `context`, `multi`, `step`, `tabs`, descriptions and `(Recommended)` handling. It returns `{question, options: [{n, label}], key}`, where `key = question + "\n" + labels.join("\n")`. It returns `null` in these cases:
   - no live dialog is found;
   - any option label starts with a box `[ ]`, `[✔]`, `[✓]` or `[x]` (a checkbox list);
   - any option number is above 9 (`hc keys` takes one key per digit);
   - fewer than 2 options remain after removing rows whose label matches `/^type something\.?$/i`. That row is dropped because the composer is the free-text field (D4). Other rows, `Chat about this` included, stay as options with their own numbers. The 1..n order and the live check run on all rows, before this removal (the cursor may sit on the dropped row).

   Evidence: dg-inbox runs this parser on the same two fixtures (`dg-inbox/tests/inbox.test.mjs:247-257`, `:288-299`).
2. **D2 Answer helper (`CHANGED`, `answerArgs`, `answerDialog`, pure, in `cards.js`).**
   - `cards.js` gains the import line `import { parseDialog } from "./chat.js";`. Both files stay free of `herdr`/`gpui` imports.
   - `CHANGED = "The question changed, nothing was pressed"`.
   - `answerArgs(address, choice)`: `{n}` gives `[["keys", address, String(n)]]`; `{text}` gives `[["keys", address, "esc"], ["send", "--force", address, "--", text]]`. The text goes after `--`, as in `sendArgs`.
   - `answerDialog(address, dialog, choice, {read, run, pause})` returns `{ok: true}` or `{ok: false, error}`:
     - a `{text}` choice whose trimmed text is blank gives `{ok: false, error: null}` and calls nothing;
     - a null address gives `NO_AGENT`;
     - `read(address)` resolves to the screen text, or null on a failed read. `parseDialog` of it must give the same `key` as `dialog.key`; otherwise `{ok: false, error: CHANGED}` and nothing runs;
     - then each `answerArgs` entry is passed to `run(args)` in order, with `await pause(500)` before the second (dg-inbox waits 500 ms between Esc and the send: `dg-inbox/mods/dg-inbox/main.js:376`);
     - a non-zero `code` stops there, with the error being the first line of `stderr` (cut to 200 characters), or `"Could not answer"`;
     - a thrown error gives its message (cut to 200 characters).
   - `sendArgs` and `sendMessage` are unchanged.
3. **D3 View: when a dialog shows.**
   - `readScreen` also sets `l.dialog = parseDialog(r.stdout)` next to `parseChat` (`main.js:238`).
   - In render and in `send`, the thread's dialog is `a.status === "blocked" && a.app === "claude-code" ? l.dialog ?? null : null`. Only Claude Code gets buttons, because dg-inbox answers other agents' dialogs differently (`dg-inbox/mods/dg-inbox/main.js:262`).
   - With a dialog, the banner shows only a send error. Without one, the banner is as today: `WAITING — answer it in its terminal` while blocked, or the error.
   - The answer block goes between the messages and the composer. It is `v_flex().flex_none().px(PAD).pt(8).gap(6)` with a top border, and holds three things:
     - a 12px `t.ansi3` line `${WAITING}: ${question}`;
     - an `h_flex().flex_wrap().gap(6)` of `button(t, "dash-opt-<n>", "<n>. <label>", (cx) => this.answer(c.id, {n}, cx), {off: st.sending})`, where a label over 60 characters is cut to 59 plus `…`;
     - an 11px `t.dim` line `Or type another answer below: Enter presses Esc on the dialog, then sends your text.`
4. **D4 View: answering.** A new method `answer(id, choice, cx)` works like `send` (`main.js:168-186`):
   - it returns when `id` is null or already sending, or when that card's thread has no dialog (D3) at the time of the call; that dialog is the one passed on;
   - it sets `{sending: true, error: null}`, then in `cx.spawn(async (cx) => …)` calls `answerDialog(address, dialog, choice, {read, run, pause})`, with:
     - `read = async (t) => { const r = await hc(["read", "--lines", String(HISTORY_LINES), t]); return r?.code === 0 ? r.stdout : null; }`;
     - `run = (args) => hc(args)`;
     - `pause = (ms) => cx.sleep(ms)`, as `dg-skills/mods/dg-skills/main.js:290` does inside a spawned task;
   - it stores `{sending: false, error}`. On `ok` it sets the live entry's `status = null`, so the screen is read again. For a `{text}` choice it also clears the box and that card's draft. On `CHANGED` it also sets `status = null`, so the new dialog shows.
   - `send(cx)` changes in one place. When the selected thread has a dialog (D3), it calls `this.answer(id, {text: this.input.value()}, cx)` and returns. Otherwise it runs today's `sendMessage` path, unchanged.
5. **D5 Comments.** The `main.js` header sentence `nothing here forces it` (`:5`) becomes a sentence saying that a waiting Claude Code agent's dialog is answered with `hc keys`, and free text over it with Esc then `hc send --force`, only after the screen is read again. The `cards.js` header (`:1-3`) adds "the keys of a dialog answer"; the `chat.js` header adds "the dialog a blocked agent waits on".
6. **D6 Docs.** README: Highlights bullet `:14` becomes `- **Reply and answer from the page.** Type and press Enter to message an agent, or click an option to answer its question.`; Usage `:52` describes the buttons, the Other text, `hc keys`, `send --force`, the `The question changed` guard, and the fallback `Agent is waiting for you`: answer it in its terminal (checkbox lists, other agents, an unrecognised dialog); Requirements `:60` adds that answer buttons are for Claude Code. RECIPE: `:3`, the banner `:19` plus an `answer block` bullet, `:34` (D6 says the composer answers when a dialog shows), a new `- **D10 answer**: …` bullet after `:43` with D1-D4, `:52-53` (new exports), `:59` (new tests and fixtures), `:67` (`Runs programs` adds `hc keys <terminal> <digit>` on an option click and `hc keys <terminal> esc` then `hc send --force <terminal> -- <text>` on Enter over a dialog, each after one more `hc read`), and a Watch out bullet: a click approves without opening the terminal; Esc on a numbered question cancels it and the text arrives as a new message.
7. **D7 Old check.** plan-dashboard-chat-ui `V2` ends with `! rg -qF '"--force"' $D/main.js $D/cards.js $D/chat.js`, which pinned "never forced". The person now wants forced typing for dialog answers, and only `answerArgs` does it. T1 changes the clause to `! rg -qF '"--force"' $D/main.js $D/chat.js` and adds under that plan's `## As built`: `- 2026-12-12: V2 narrowed by plan-dashboard-answer-blocked: "--force" is allowed in cards.js (answerArgs, dialog answers only).`

## Alternatives considered

- **A second text field for "Other":** rejected. `InputState` can only be made in `init` (`main.js:55`), plan-dashboard-chat-ui `V2` pins exactly one, and the composer is idle while the agent is blocked.
- **Arrows plus Enter instead of the number:** rejected. They depend on the cursor row, which can move in the terminal between the read and the click. dg-inbox presses the number for Claude Code (`dg-inbox/mods/dg-inbox/asks.js:176`).
- **Import dg-inbox's `asks.js`:** rejected. Mods do not import each other (`chat.js:2`, and no cross-mod import in the repo: planner `rg 'from "\.\./\.\./|from "\.\./dg-'`, 2026-12-12).
- **Press without reading again:** rejected. A stale button could approve a newer, unseen dialog. One extra `hc read` per click is cheap.
- **Checkbox lists (toggle by number, then `right`):** rejected for now. They need a Next button and state, and the request names single-choice lists.
- **Pick the "Type something" row, then type:** not chosen, see Open questions. Nothing in the repo shows it works, and keys cannot be pressed in a real agent while planning.

## Non-goals

- Multi-select (checkbox) lists, Codex/pi/Antigravity dialogs, an Esc/Cancel button.
- Changing the non-blocked send, the sidebar or the unread logic.

## Risks

- **Layout drift.** `fixture-permission.txt` is the boxed layout from dg-inbox's tests. The current Claude Code layout is [UNVERIFIED: Manual 1]. The parser strips box edges and walks over rule lines, so both forms should parse.
- **A click is an approval.** By design. The read-again guard (D2) and the off state while sending prevent double or stale presses.
- **Stale buttons.** After an answer, the old buttons show until the next read, which is forced at once (D4). A click in between reads again and gets `CHANGED`.
- **Esc semantics.** Free text over an AskUserQuestion list cancels the question, and the text arrives as a new message. This is the path dg-inbox ships (`dg-inbox/mods/dg-inbox/main.js:375-376`) [ACK: Manual 3].

## Rollback

Revert the T1 commit: the code, tests, fixtures, docs and plan-dashboard-chat-ui's `V2` clause come back as at `2d8dbf3`.

## Context

- View: `dg-dashboard/mods/dg-dashboard/main.js:55-58` (one `InputState`), `:167-186` (`send`), `:229-247` (`readScreen`, `parseChat` at `:238`), `:419-420` (banner), `:458-473` (messages, composer, thread).
- Model: `cards.js:9-10` (`WAITING`, `NO_AGENT`), `:22-37` (`sendArgs`, `sendMessage`). Parser: `chat.js:1-79`.
- Source of the parser and keys: `dg-inbox/mods/dg-inbox/asks.js:5-9`, `:23-98`, `:159-182`; `dg-inbox/mods/dg-inbox/main.js:372-377` (`hc keys`, 500 ms, `send --force`); fixtures `dg-inbox/tests/inbox.test.mjs:7-22`, `dg-inbox/tests/fixture-askuserquestion.txt`, `fixture-multiselect.txt`.
- Look: `look.js:181` (`button(t, id, label, onClick(cx), {kind, off})`).
- Host: `~/.config/herdr-app/herdr.d.ts:195-196` (`AgentInfo.app`, e.g. `"claude-code"`); `hc keys --help` and `hc send --help` (planner run 2026-12-12: `--force` "Type even if the program is blocked").
- Docs: `dg-dashboard/README.md:14`, `:52`, `:60`; `dg-dashboard/RECIPE.md:3-71`.
- Pins: `docs/tasks/plan-dashboard-chat-ui.md:89-92`; `docs/tasks/plan-dashboard-v2.md:108`, `:113`; `docs/tasks/plan-gallery-marketing.md:95`; `docs/tasks/plan-rail-git-tabs.md:99`.
- Live screen: no agent was blocked during planning (`hc ls`, 2026-12-12), so no live dialog was read. No keys were pressed.
- Consultants: none. The planner runs on strong (opus), so per the planner rules plan-review gives the second read.

## Task detail

### T1 Dialog answers (medium, mid)

Follow D1-D7 exactly.
1. Fixtures:
   - `cp dg-inbox/tests/fixture-askuserquestion.txt dg-inbox/tests/fixture-multiselect.txt dg-dashboard/tests/`.
   - Write `dg-dashboard/tests/fixture-permission.txt` with the 14 lines of `dg-inbox/tests/inbox.test.mjs:8-21`, from `● Bash(rm -rf build)` to the `╰…╯` line, verbatim.
2. `chat.js`: update the header and append `parseDialog` (D1), with a one-line comment in the file's voice.
3. `cards.js`: add the import, then `CHANGED`, `answerArgs`, `answerDialog` (D2) after `sendMessage`, each with a comment in the file's voice. Update the header (D5).
4. `main.js`:
   - Import `parseDialog` from `./chat.js`, and `answerDialog`, `CHANGED` (if used) from `./cards.js`.
   - Do D3 and D4.
   - Click handlers take `(cx)` through `button` (`look.js:181`).
   - Do not write `"--force"` anywhere in `main.js`: the args come from `answerArgs`.
   - Keep every string that plan-dashboard-chat-ui `V2` and plan-dashboard-v2 `V10` pin.
5. Tests: add the three `parseDialog` cases to `chat.test.mjs` and the four answer cases to `cards.test.mjs`, with the exact names in V1 (see Tests). Fixtures are read with `readFileSync(new URL("./<file>", import.meta.url), "utf8")`.
6. Docs: D6. Keep README line 3, `page tab`, `ctrl-space 6`, `Agent is waiting for you`, and 3-6 Highlights bullets in the `- **…** ` form.
7. Edit `docs/tasks/plan-dashboard-chat-ui.md` as D7 says. Change nothing else there.
8. Run V1-V4.

## Tests

- T1, `chat.test.mjs`:
  - `parseDialog: a permission dialog gives its question and three numbered options`: `fixture-permission.txt` gives question `Do you want to proceed?` and options `[1, "Yes"]`, `[2, "Yes, and don't ask again for rm commands"]`, `[3, "No, and tell Claude what to do differently (esc)"]`; `key` is a string with the question.
  - `parseDialog: the real AskUserQuestion screen drops the Type something row and keeps each number`: `fixture-askuserquestion.txt` gives numbers `[1, 2, 3, 5]`, with labels starting `Responder pelo card`, `Responder no terminal`, `Cancelar o teste`, `Chat about this`. The question matches `/Teste do Inbox/`.
  - `parseDialog: a checkbox list, a prose list above the input box and a blank screen give null`: `fixture-multiselect.txt` gives null. An agent message `● Steps:\n  1. Build\n  2. Test` followed by a rule line, `❯ ` and a rule line gives null. `""` and `null` give null.
- T1, `cards.test.mjs`, with injected `read`, `run` and `pause` that record their calls:
  - `answerArgs: an option is its number key; free text is esc, then send --force with the text after --`: `{n: 2}` gives `[["keys", "t7", "2"]]`; `{text: "--x"}` gives `[["keys", "t7", "esc"], ["send", "--force", "t7", "--", "--x"]]`.
  - `answerDialog: reads the screen again and presses only when the same dialog is up`: when `read` returns the permission fixture, `{n: 1}` runs `["keys", "t7", "1"]` and gives `{ok: true}`. When `read` returns the AskUserQuestion fixture or null, it gives `{ok: false, error: CHANGED}` and `run` is never called.
  - `answerDialog: free text presses esc, waits 500 ms, then sends forced`: `run` gets the two arg lists in order, and `pause` gets `500` once, between them. The text is trimmed.
  - `answerDialog: a failed press is its error; a null address is No agent; blank text sends nothing`: `run` returning `{code: 1, stderr: "no such terminal\nmore"}` gives the error `no such terminal`, and the send is not run. A null address gives `NO_AGENT`, and `read` is not called. `{text: "  "}` gives `{ok: false, error: null}`, and nothing is called.

## Manual steps

Validated by build and tests only, NOT tested live. Use a throwaway Claude Code agent in a scratch folder.

1. **Permission dialog.** Ask the agent to run `echo hi` (not allow-listed). Open its Dashboard thread. The answer block shows `Agent is waiting for you: Do you want to proceed?` and buttons `1. Yes`, `2. Yes, and don't ask again…`, `3. No…`. Click `1. Yes`: the command runs and the block goes away within about 2 s.
2. **Numbered question.** Ask the agent to use AskUserQuestion with three options. One button per option shows, plus `Chat about this`; there is no `Type something` button. Click option 2: the agent continues with it.
3. **Other text.** Repeat step 2, type `none of these, use X` in the box and press Enter. The dialog closes, and the agent receives the text as a message.
4. **Changed question.** Repeat step 1, then answer it in the terminal and click a button in the Dashboard before the block goes away. The banner shows `The question changed, nothing was pressed`, and nothing is typed.
5. **Normal send.** With the agent idle, send `hello`; it arrives as before. A blocked Codex or other non-Claude agent, if you have one, still shows `answer it in its terminal`.

## Todo

- [ ] T1 Dialog parser, answer helper, answer block, tests, docs; narrow plan-dashboard-chat-ui V2 (V1, V2, V3, V4)
- [ ] Manual 1 Permission dialog
- [ ] Manual 2 Numbered question
- [ ] Manual 3 Other text
- [ ] Manual 4 Changed question
- [ ] Manual 5 Normal send

## As built
