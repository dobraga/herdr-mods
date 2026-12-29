# Inbox

One ranked list of everything that needs you, in a side panel of the rail (`dg-nav`): agents that are blocked or finished, pull-request alerts, scheduled task runs, and "ask cards" that let you answer a waiting agent right from the list. You scan one place instead of hunting through tabs, and answer a permission prompt or a multiple-choice question with one click.

![Inbox](preview.png)

## What you see

A vertical panel, full width of its host: a rounded (10px) frame with a 1px border on the theme background, 13px text.

- **Header** (46px): a tinted inbox tile, `Inbox`, and a dim subtitle (`N need you` or `Nothing needs you`). Right side: an eye icon button (`Show seen` / `Hide seen`, bright when seen rows are shown) and, when anything is unseen, a `Mark all seen` check-circle icon button.
- **Sources**: a segmented switch `All`, `Asks`, `Agents`, `PRs`, `Tasks`, `Skills`, each with a dim count when above 0; the chosen one is raised. A source turned off in settings is not drawn.
- **Hints**: `N more in other profiles` (dim, 11px) when a space profile hides rows; a red error line; a dim classifier note.
- **List** (scrolls, with a vertical scrollbar), grouped under small captions `NEEDS YOU NOW`, `REVIEW`, `NEW FOR YOU`, each with a count chip. Empty list: a centred tile with `Nothing needs you` and a dim hint.
- **Plain row** (a card): a 28px tone-tinted tile (terminal, check-circle for DONE, git-compare for PRs, clock for tasks, layers for skills), a bold truncated title, the age at the right (`now`, `5m`, `2h`, `3d`), then a line with a tinted kind tag (text colour by tone: error red, done green, blocked amber-by-theme, accent) and an optional one-line muted body. Icon buttons at the right: `Mark seen` (check, if unseen) and `Dismiss` (x). Seen rows are drawn at 60% opacity.
- **Ask card**: same tile and tag. Title is `<space> · <tab>`, with age and the `Open terminal` and `Dismiss` icon buttons. The tag line also holds the step (`2/4`, or tab labels prefixed `✔`/`○`). Then the question (12px), optional dim context, the option buttons (full width, wrapped text), a framed text input (placeholder `Other answer`) with `Send`, and a button row (`‹ Back`, `Next ›`, `Continue`, `Retry`). Recommended options are marked `★` and drawn primary (solid).
- **Answered strip**, pinned below the scroll area with a top border: `ANSWERED · N`, a `Clear` link, and the last 4 answers as `<space> · <answer>` lines.

## How it behaves

Agent status mapping (from `agents()`):
- **blocked**: if an ask card was read from its screen, one card (`QUESTION`/`APPROVAL`/`DECISION`/`QUESTIONS`, section NEEDS YOU NOW); otherwise a plain `AGENT` row, body `Waiting for you`.
- **done**: a `DONE` row (`<space> · <tab> finished`) in REVIEW. With the plain-text classifier on, a finished agent whose last message asks something also gets a text card; if its last output is an API/login error it gets a red `STOPPED` card (with `Continue` unless logged out).
- **working / idle**: not listed.

Sources and sections: asks and failed/missed task runs and error-level PR alerts go to NEEDS YOU NOW; done agents, warning PR alerts and task runs with a warn alert step to REVIEW; info PR alerts and finished task runs to NEW FOR YOU. Within a section, newest first. Dismissed rows are always hidden; seen rows hidden unless `Show seen`, except asks, which stay.

Clicks and keys:
- Click a plain row: opens it (agent row `agent.focus`; PR row runs `dg-nav.view:prs` after setting the focused PR key; task row runs `dg-nav.view:tasks`) and marks it seen.
- `Seen` marks one row (PR alert gets `read: true`; task run is marked seen through `herdr-tasks seen <run>`). `Dismiss` hides it (a dismissal hides only the card it was made on, never a later ask of the same question).
- Dialog options (permission/choice) send the option number as a key press; agents using arrow navigation (Antigravity) get down/up arrows and Enter. Multi-select cards tick boxes locally; `Confirm (n)` presses only the number keys that differ, then right-arrow. `‹ Back` / `Next ›` send left/right. Free text over a dialog presses Esc, waits 500ms, then types the text. Text cards: click a question to expand its offered options; with several questions each pick is a draft and `Send answers (k/n)` sends them as one numbered message.
- While an answer is in flight all card controls are dimmed (45%) and ignored. Delivered = the agent left the dialog, showed the next dialog, or started working (checked every 120ms, up to 8s; Back/Next only 1.5s and then just reopen). On a miss it retries once (Enter if the text sits in the input box, else resend); if still nothing the card shows `Not delivered: the agent did not react.` and `Retry`.
- Cards vanish when the agent moves on (answered elsewhere or closed).
- A toast (`notify`) fires once per agent request (not per question of a set; 5s gap starts a new request), for the active profile only, never for the first scan after start; `STOPPED` is level `warning`. Setting `notify`: `asks` (default), `all`, `off`.
- Auto-seen: while the view is shown for N seconds (3/5/10/20, default 5), informational rows (section NEW FOR YOU, not agents) are marked seen; with the Agents filter open, `DONE` agents too. Asks, failures and review requests are never auto-seen.
- Space profiles: with a profile active, only its rows and profile-less rows show.
- Machine: rows follow the chosen machine (`space-folders.machine`): agents and asks by address prefix; task runs (`herdr-tasks`), skill nudges and the maintenance log are read on that machine through `machine-io.js`; PR alerts are filtered by their `machine`. The classifier, toasts and `state.json` stay on this computer.

Timers: agents scanned every 400ms (a terminal is read only when its `status:seq` changed); settings reloaded every 15s; task runs every 30s (or from `tasks.runs`, below); re-render every 60s for ages; auto-seen check every 1s.
- **Task runs source** (`shared-runs.js`, `runsFromShared`): the Inbox reads `shared("tasks.runs")` that dg-tasks publishes (its runs and task folders, with `at` and `on`). It is used when `at` is at most 45 s old and `on` equals this Inbox's machine (`space-folders.machine`); otherwise, or after the Inbox's own write (approve, reject, seen), it polls `herdr-tasks history --limit 100` and `ls` itself. The Inbox never publishes `tasks.runs`; after Approve or Reject it sets `tasks.poke` so the Tasks panel re-reads (and republishes) its history at once.
- **Task approvals**: a run of `herdr-tasks history` with status `waiting` is an ask card (kind APPROVE, key `approve-<run id>-<step id>`, profile from its task's folder like other task runs). Approve runs `herdr-tasks run <task> --from <step> --retry-of <run> --approve` on the run's machine; Reject runs `herdr-tasks reject <run> --step <step>`, which ends the run as `cancelled` (the steps after it do not run; the run then shows as a read task row). Dismiss only hides the card. The card shows the approval step's message when the run recorded one. A task has one approval card, for its newest run; runs started by an event (they carry `event`) each keep their own card, so a second event does not hide the first one's plan. An approval that expired ends the run as `cancelled`.
- **Task alerts**: a task run whose `steps` hold alert records (`level` "info" or "warn", status done) stays one row (`task-<run id>`): kind INFO or WARN instead of TASK, body the error or reason then each alert message, joined by " · "; a warn alert moves a finished run to REVIEW (tone blocked), an info alert keeps it in NEW FOR YOU (tone accent), a failed or missed run stays in NEEDS YOU NOW. Seen and Dismiss work as for any task row.

## Built from

Files in `mods/dg-inbox/`:
- `mod.json`: `{ "place": "none", "title": "Inbox" }` (it is a child of the side bar's `sidebar-body` stack, not placed by itself).
- `main.js`: the `Inbox` view class (default export): scanning, answering, rendering.
- `items.js`: pure model: `DEFAULT_SETTINGS`, `normalizeSettings`, `parseState`/`serializeState`/`pruneState`, `profileOf`, `classifierFor`, `buildItems`, `inProfile`, `rank`, `needsYouCount`, `hiddenElsewhere`, `autoSeenItems`, `SECTIONS`.
- `asks.js`: pure screen reading: `parseDialog` (numbered options at the bottom of the last 45 lines, requires a live footer or cursor marker, understands Claude Code multi-question tab bars and `Question n/m`, `[ ]`/`[✔]` boxes, strips `(Recommended)`), `parseStopped`, `lastMessage`, `classifyPrompt`, `parseClassifier`, `answerPlan`, `composeAnswers`, `decisionLine`, `dialogId`, `hash` (FNV-1a), `SUPPORTED_APPS = claude-code, codex, pi, agy, antigravity`.
- `look.js`: the Shared look, a byte-for-byte copy of the helpers (`tile`, `header`, `iconButton`, `segmented`, `tag`, `caption`, `emptyState`, `button`, `cardRow`, `field`) used by the Explorer, Skills, Inbox, PRs, Settings and Spaces panels (`dg-changes/tests/look-copies.test.js` checks the copies).
- `eye.svg`, `eye-off.svg`: the Show/Hide seen icons (copies of the `dg-changes` ones).
- `inbox.svg`: 24x24 lucide-style inbox-tray icon (stroke currentColor, 1.8). No `icon-map.js`, no other art.

Imports: `gpui-kit` (`View`, `div`), `gpui-base` (`v_flex`, `h_flex`, `InputState`, `Input`, `Scrollbar`), `herdr` (`agents`, `layout`, `spaces`, `appHome`, `checking`, `exec`, `hc`, `home`, `notify`, `readTextFile`, `run`, `setShared`, `shared`, `theme`, `writeTextFile`). `init` returns early when `checking()`. `InputState.new` can only run in `init`, so 8 inputs are pre-made and lent to cards (at most 8 open asks have a text box).

Props: none (`_props` unused).

Herdr commands via `run`: `agent.focus {terminal}`, `dg-nav.view:prs|tasks|skills`. The Inbox is on screen when `visible()` holds: `const nav = shared("nav.view"); nav?.side === "inbox" && !nav?.collapsed` (the side bar stays shown beside a page).

Alert cards: dg-agents publishes every undismissed card as `shared("agents.alerts")` = `{cards: [{id, kind, text, sub, action: {go, terminal}}], more}`. Under an `ALERTS` caption (only when there is a card) the Inbox draws the first 3 as compact rows (2px left border: `t.ansi1` for usage and disk, `t.blocked` for waiting, `t.dim` otherwise; text 12px, dim 10.5px sub line, a × button) and its own dim `+N more` row. A click runs `agent.focus {terminal}` when `action.terminal` is set, then `dg-nav.view:<action.go>`; disk (no `go`) does nothing. × runs `dg-agents.dismiss-alert:<id>` and never touches `alerts.dismissed` (dg-agents owns it).

Programs run:
- `hc read <address>` (read an agent's screen), `hc keys <address> <keys...>`, `hc send [--force] <address> <text>`.
- `herdr-tasks version | history --limit 100 | ls | seen <runId> | ask --agent <a> [--model m] [--effort e] --prompt-file <file> --timeout 60` (the last is the optional plain-text classifier; it calls a model).
- `mkdir -p`, `rm -f` via `exec`.

`shared()` keys:
- Read: `dg-spaces` (key `""` or the machine name: `of`, `list`, `spaceProfiles`, to map a space to a profile; read from each space's own machine entry), `space-folders.profile` (active profile), `space-folders.machine` (chosen machine, null = no filter), `forge.notifs` (array of `{id, title, body, level, at, read, prKey, profile}`).
- Read: `agents.alerts` (from dg-agents). Written: `inbox.count` = `{ needsYou, alerts }` (`alerts` = the number of cards in `agents.alerts`, all undismissed cards, not only the 3 drawn; `counts.js` `inboxCounts({items, alerts, profile})`; set in `render` and by a separate 1 s timer that runs while the panel is hidden, only when the value changed), `forge.notifs` (marks items `read: true`), `forge.focusPrKey` = `{ key, seq }`.

Files outside the mod folder, under `~/.config/herdr-app/data/inbox/` (appHome): `settings.json` (read; written by the settings mod), `state.json` (read once, then written, debounced 300ms; `{version:1, seen, dismissed, answered, classified}`, pruned to `retentionDays` default 14, answered capped at 100), `decisions/<space-slug>.md` (appended decision log, one line per answer), `tmp-<hash>.txt` (classifier prompt, deleted after).

Settings defaults: `classifier {agent:"claude", model:"", effort:""}`, `profiles {}` (per-profile classifier), `asks {enabled:true, plainText:false, decisionsLog:true}`, `sources {agents,asks,prs,tasks,skills: true}`, `notify "asks"`, `autoSeen true`, `autoSeenSeconds 5`, `retentionDays 14`.

Binary lookup: `herdr-tasks` on PATH if `herdr-tasks version` exits 0, else `~/.local/bin/herdr-tasks`.

Skills source (items.js `skillItems`, loaded by `loadSkills` every 30 s and once at start): all rows in REVIEW, kinds `EVOLVE` and `SKILLS`, group `skills`.
- Marker `~/.local/state/skill-learning/nudges/<tool>-<session>.json` `{v:1,tool,session,cwd,calls,corrections,why,at}` -> `EVOLVE`, title `<cwd basename> · <tool>`, body "N tool calls, M corrections since the last review: run /skill-evolve", key `skill-<tool>:<session>:<at>`. Malformed or missing files are skipped.
- Log `.maintenance.log` events: only the LATEST `check` yields rows. Its `archive_due` names minus any name in a later `archive` event `moved` (`{name,id}`, auto or manual) or a later `pin` event `name` form the "ready to archive" row (none left, no row); the `doctor_fail` row also comes only from the latest check. Keys stay `skills-due-<at>` / `skills-doctor-<at>`.
- `<~/.claude/skills resolved with readlink -f>/.maintenance.log` (JSONL `{at,event,...}`): `check` with non-empty `archive_due` -> "N skills ready to archive: a, b"; `archive` with `auto:true` and moved skills -> "Auto-archived a, b. Restore: Skills > Archived, or `skill_usage.py restore <id>`"; `check` with `doctor_fail > 0` -> "Skill doctor: N failing". Keys `skills-due|auto|doctor-<at>`.
- Rows older than `retentionDays` are left out. A click sets shared `loadout.tab` = `{tab:"skills", section:"maintenance", seq}`, runs `dg-nav.view:skills`.
- Toast per new row (`notify` not `off`), none on the first read (`newSkillItems`).

## Watch out

- **Runs programs**: `hc` (reads agent terminals, types keys and text into them), `herdr-tasks`, `mkdir`, `rm`, `readlink -f` and `ls` (skills source). Answering a card literally presses keys in the agent's terminal.
- **Network / model**: no direct network access. Plain-text detection (off by default, `asks.plainText`) calls a model through `herdr-tasks ask`; capped at 6 calls per minute, each message classified once (hash cached in `state.json`), only when the last message looks like a question.
- **Reads/writes outside its folder**: `~/.config/herdr-app/data/inbox/*` only (and the terminal contents of every supported agent). The skills source reads, never writes, `~/.local/state/skill-learning/nudges/*.json` and the skills folder's `.maintenance.log`.
- **Depends on sibling mods** (it shows nothing for a source whose producer is absent; asks and agents still work):
  - `dg-status-bar` produces `forge.notifs` and `forge.focusPrKey`.
  - `dg-prs` consumes `forge.focusPrKey` and must be the `prs` panel of the side bar's stack.
  - `dg-tasks` provides the Tasks view (the `tasks` child) and `herdr-tasks` data; `tasks/main.js` uses its own unrelated `dg-inbox` feed name.
  - `dg-spaces` produces `dg-spaces`, `space-folders.profile` and `space-folders.machine`.
  - `dg-nav` hosts it: its rail lists the Inbox icon (`mods/dg-inbox/inbox.svg`) and reads `inbox.count` (`needsYou + alerts`) for the badge, and the layout must have the side bar's `sidebar-body` stack with a child `inbox`.
  - `dg-settings` has the `Inbox` section that writes `data/inbox/settings.json` (without it, edit that JSON by hand).
- Non-Herdr programs required: `hc` and `herdr-tasks` (the latter only for the Tasks source and the classifier).
- Screen reading is heuristic: it depends on how Claude Code, Codex, Pi and Antigravity draw dialogs (numbered options, `Esc to cancel` footers, `●` message bullets, `❯` cursor). A UI redesign in those agents breaks card detection; the agent still shows as a plain `AGENT` row.
- Only agents whose `app` is in `SUPPORTED_APPS` are read.
- No `setTimeout` in the runtime: waits use `cx.timer.after`. A click's `cx` dies at the first `await`, so answers run in `cx.spawn`.
- State is read once at start; a second Herdr window will not see marks live. Writes use the read-before-write expected-content check of `writeTextFile`.
- Card ids: a card key is its agent address plus a hash of question and options, so the next question of a set is a new card.
- Text boxes: only 8 open asks get an input; more cards render without one.
- No keys.json needed.
- The 400 ms scan redraws only when a card came or went or an error showed (a redraw repaints the whole window); agent status redraws come from Herdr itself.

## Done when

- `herdr-app check mods/dg-inbox` passes.
- With the other mods present, the Inbox row of the nav opens the list with the six chips and `Nothing needs you.` when idle.
- A Claude Code permission prompt in a blocked agent shows an `APPROVAL` card with numbered buttons; clicking one presses that number in the terminal and the card disappears.
- A finished agent shows a `DONE` row; clicking it focuses that terminal and marks it seen.
- `Dismiss` hides a row; `Show seen` reveals seen rows.
- Turning a source off in settings removes its chip and rows.
- `inbox.count` in shared state is `{needsYou, alerts}`: `needsYou` is the `NEEDS YOU NOW` count and `alerts` the number of alert cards, kept current by a timer even while another side panel is selected.
- `state.json` appears under `~/.config/herdr-app/data/inbox/` after the first mark, and an answered card adds a line to `decisions/<space>.md` (when `decisionsLog` is on).
