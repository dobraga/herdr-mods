# Plan: Tasks detail screen gets the list's look

Status: checks pass (V1, V2, V3, V4, V5, V6, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Opening a task shows the same visual language as the Tasks list: icon tiles, a tinted Run pill, quiet icon buttons with hover labels, cards for fields, command and history. Every click does what it does today.

## Approach

Restyle only the detail screen, reusing the helpers the list got in `8799112`; no new behaviour.

- Run stays a split button: tinted Run pill plus a small arrow that opens a styled "Run in new tab" menu. Alternative: a segmented "History / New tab" switch; it changes how Run works and adds state.
- Schedule, Pause, Pin, Edit and Delete become quiet icon buttons with hover labels (the toolkit has tooltips; the list's icon buttons get them too). Alternative: labelled buttons; five labels do not fit one row at panel width.
- Delete stays a two-click confirm: first click swaps the red trash icon for a red "Confirm delete" pill.
- Fields go in one tidy two-column card. Alternative: chips; long folder paths and labels need room.
- Command in a code card (monospace, coloured as now); set steps as small cards with kind icons; history as rows in a card with a status dot, info, duration and age right-aligned, failed rows tinted red.
- The back arrow becomes a quiet chevron icon; the shared header tile stays as in the list.

## Steps

- T1 Detail screen restyled, two icons added, Tasks recipe updated
- T2 (verify row)

## Tests

- V1 Tasks passes its tests and Herdr's check.
- V2 The list keeps its new look.
- V3 Tasks still follows the space's machine.
- V4 Detail uses the pill, run-menu chevron, icon buttons, new icons, code font, tooltips.
- V5 Every detail action is still wired to the same handler.
- V6 The recipe describes the new detail screen.
- Manual: detail of a command, a prompt and a set at default panel width, dark and light theme.
- Manual: Run, Run in new tab, Schedule, Pause/Resume, Pin, Edit, Delete confirm, Retry, history click.
- Manual: hover labels appear on every icon button, in the list too.

## Risks

- Icon-only actions rely on hover labels; nothing on screen names them until you hover.

## Open questions

- Should the list header's "+" also become a quiet icon button? Default: no, list untouched.
- Should history show more than the last 30 runs? Default: no, 30 as today.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`, symlinked into `~/.config/herdr-app/mods/`; Tasks = the `dg-tasks` mod; detail screen = `renderDetail` in `dg-tasks/mods/dg-tasks/main.js`, shown after clicking a task row; upstream = `stefanoginella/herdr-powertools` (Apache-2.0), read from a read-only clone in the session scratchpad, never run; Quick Actions = upstream package `packages/quick-actions`; gpui-kit / gpui-base = Herdr's UI toolkit imports; `herdr-app check <dir>` = Herdr's mod validator; `tint(color, alpha)` = theme hex colour plus a 2-digit alpha suffix (`main.js:71`); `iconButton`, `runPill`, `segmented`, `meta`, `kindIcon` = view helpers added by commit `8799112` (`main.js:627-660`, `:757-767`); `section` = the list's caption-with-count helper, today a local const in `renderList` (`main.js:771-772`); `WC` = the prefix `mods/workspace-chrome/` (`main.js:72`), icons of Herdr's built-in workspace-chrome mod at `~/.config/herdr-app/mods/workspace-chrome/`; lucide = the open icon set those built-in icons come from; theme colours `accent`, `ansi1` (red), `ansi2` (green), `working` (yellow), `dim`, `muted`, `surface`, `raised`, `background`, `popover`, `hover`, `border` = fields of `theme()`; RECIPE = `dg-tasks/RECIPE.md`, the mod's rebuild description; plan-powertools-learnings, plan-machine-follow = other open plans in `docs/tasks/`. machine = the computer a space is connected to (local or remote), the Tasks panel follows it (`tasksOn`, `writeOn`, plan-machine-follow); `ago(iso)` = `dg-tasks/mods/dg-tasks/main.js:78`, relative age text; `duration(seconds)` = the helper at `main.js:93` that formats run time; icon paths like `mods/dg-tasks/x.svg` are relative to `~/.config/herdr-app/`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/powertools-learnings` (already exists and is pushed; no new branch). One worker task, looks only.

- `dg-tasks/mods/dg-tasks/main.js`:
  - `:12` add `settings` to the `herdr` import. Behaviour change: no.
  - `:627-633` `iconButton`: add `.tooltip(tip)`, fix the stale comment "(no tooltip API)". Behaviour change: no (hover label only; also shows on the list's pin and clock buttons).
  - `:635-643` `runPill(id, running, onClick, label = "Run")`: last child uses `label`; list call sites unchanged. Behaviour change: no.
  - `:725-736` `header`: back button `this.button("back", "‹", …)` at `:729` becomes `this.iconButton("back", WC + "chevron-left.svg", "Back", the handler of Task detail step 6, t.muted)`. Behaviour change: no.
  - `:769-772` and its three calls `:807,:812,:821`: lift `section` to a method `section(label, n, t)` with the same body; `renderList` calls `this.section(…)`. Behaviour change: no.
  - `:849-855` `taskRow`: lift the `sub` expression (`:852-853`) into a method `statusText(r)`; `taskRow` calls it. Behaviour change: no.
  - `:895-955` `renderDetail`: rewritten per Task detail. Behaviour change: no.
- Create `dg-tasks/mods/dg-tasks/trash.svg`, `dg-tasks/mods/dg-tasks/pause.svg` (content in Task detail).
- `dg-tasks/RECIPE.md:11` (header sentence about `‹`), `:22` (Detail view paragraph), `:53` (`herdr` functions: add `settings`), `:61` (Art: add `trash.svg`, `pause.svg`, `chevron-left`, `chevron-down`, `square-pen`; glyph sentence stays true). Behaviour change: no (docs).
- Not touched: the form view (`renderForm`, `renderStep`, `dropdown`, `pills`, `button`), `scriptRow`, `inboxRow`, `nextRow`, every non-render method, `store.js`, `machine-io.js`, `tools/tasks`, `docs/tasks/plan-session-hibernate.spec.md` and every other doc.

Prerequisites: HEAD `d665a2f` (`git rev-parse --short HEAD`, 2026-12-11; two later commits touch only dg-file-view and dg-tabs; no owned path changed since `8799112`). `git status --short` is empty for every owned path; the only dirty files are `docs/tasks/plan-session-hibernate.spec.md` (modified) and `docs/tasks/archive/2026-12-remote-media-preview.md` (untracked), neither owned. Tools on PATH: `bun`, `herdr-app`, `rg`, `bash`. Baseline 2026-12-11 (run by the planner): V1 passes (`bun test dg-tasks/tests`: 10 pass, 0 fail, 2 files; `herdr-app check` passed), V2 and V3 pass. Icons verified present in `~/.config/herdr-app/mods/workspace-chrome/`: `chevron-left.svg`, `chevron-down.svg`, `square-pen.svg`, `pin.svg`, `terminal.svg`. `.tooltip(text)` is in the vendored toolkit types (`dg-tasks/mods/dg-tasks/gpui-kit.d.ts:989`) and used live by `dg-changes/mods/dg-changes/main.js:1077` and `dg-prs/mods/dg-prs/main.js:287`. Open plans naming an owned path: (1) `plan-powertools-learnings` (checks pass, open for its live Manual steps 1-4): its T1 owns `dg-tasks/mods/dg-tasks/main.js`, `play.svg`, `dg-tasks/RECIPE.md` and is implemented in `8799112`; its checks 1 and 2 pin the list look and are copied here verbatim as V1, V2. Its Manual step 1 (Tasks at 368 px, light theme) can be done together with this plan's Manual step 1. (2) `plan-machine-follow` (checks pass, not closed): its check 15 pins `main.js` (`tasksOn(`, `writeOn(`, no `!this.on`) and `machine-io` in RECIPE; copied verbatim as V3. Its range list (`main.js:1-20, …, 745-785`) is stale after `8799112`; T1 edits none of the machine code.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Detail restyle: tooltip in iconButton, runPill label, back chevron, `section` and `statusText` methods, new `renderDetail`, trash and pause icons, RECIPE | medium | mid | Modify `dg-tasks/mods/dg-tasks/main.js`; Create `dg-tasks/mods/dg-tasks/trash.svg`; Create `dg-tasks/mods/dg-tasks/pause.svg`; Modify `dg-tasks/RECIPE.md` | - | 1 | V1, V2, V3, V4, V5, V6 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-tasks-detail-look.md` | T1 | 2 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-tasks-detail-look.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: herdr-app check dg-tasks/mods/dg-tasks 2>&1 | grep -q 'check passed' && bun test dg-tasks/tests
V2: test -f dg-tasks/mods/dg-tasks/play.svg && rg -q 'mods/dg-tasks/play\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'iconButton\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'segmented\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'KIND_ICON' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\[r\.kind\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'child\(KIND_GLYPH\.script\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'Glyphs: `▸` script' dg-tasks/RECIPE.md
V3: ! rg -q 'on this computer only|this\.on \? \[\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q '!this\.on\b' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'tasksOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'writeOn\(' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'machine-io' dg-tasks/RECIPE.md
V4: test -f dg-tasks/mods/dg-tasks/trash.svg && test -f dg-tasks/mods/dg-tasks/pause.svg && rg -q 'mods/dg-tasks/trash\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'mods/dg-tasks/pause\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'chevron-left\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'chevron-down\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'square-pen\.svg' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '\.tooltip\(tip\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'runPill\("d-run"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'd-run-more' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'runPill\(`retry-' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'label = "Run"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'settings\(\)\.font_family' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'statusText\(r\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.section\("HISTORY"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'this\.button\("(back|d-run|d-run-more|d-sched|d-pause|d-pin|d-edit|d-del)"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'this\.button\(`retry-' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'KIND_GLYPH\[ref\.kind\]' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && ! rg -q 'no tooltip API' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js
V5: rg -q 'this\.remove\(r, deleting, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.runRow\(r, cx, true\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.runMenu = this\.runMenu === r\.id \? null : r\.id' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'id\("d-run-tab"\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.retryFrom\(r, h\.run, failedStep, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.togglePause\(r, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'this\.open\(h\.run, cx\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'status !== "running"\)\.slice\(0, 30\)' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q '"d-del"' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'Confirm delete' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js && rg -q 'terminal, not in History' dg-tasks/mods/dg-tasks/{main,list,detail,editor,polling,common}.js
V6: rg -q '\*\*Detail view:\*\*.*code card' dg-tasks/RECIPE.md && rg -q 'trash\.svg' dg-tasks/RECIPE.md && rg -q 'pause\.svg' dg-tasks/RECIPE.md && rg -q 'chevron-left' dg-tasks/RECIPE.md && rg -q 'tooltip' dg-tasks/RECIPE.md && rg -q '`settings`' dg-tasks/RECIPE.md && ! rg -q 'a `‹` back button' dg-tasks/RECIPE.md
```

The session runs checks with `bash -c` from the repo root. V1-V3 are copies of plan-powertools-learnings checks 1-2 and plan-machine-follow check 15 (regression). V5 passes on the baseline too: it guards that the rewrite keeps every handler.

## Decisions (full)

- **D1 Looks only.** Every handler, state field (`runMenu`, `deleting`, `view`), id used by a handler, history source (`this.runs`, not running, first 30) and every visible value stays. Only layout, colour, icons and fonts change. Source: the request ("keep behaviour unchanged").
- **D2 Split Run, not a segmented run target.** `runPill("d-run", running, …, running ? "Running…" : "Run")` keeps today's label; for `r.kind === "command"` a 24 px tinted chevron segment `d-run-more` (same toggle as `main.js:913`) sits 1 px to its right. The menu (`d-run-tab`) becomes a popover card styled like `dropdown`'s list (`main.js:708-715`): `rounded(8)`, `bg(t.popover)`, border, `p(4)`, one 28 px option row with a 13 px `WC + "terminal.svg"` icon, "Run in new tab" and the dim "terminal, not in History" on the right. Same handlers and `stop_propagation`. The segment always shows `chevron-down.svg` (workspace-chrome has no chevron-up); when the menu is open the segment bg is `tint(t.accent, "33")`. Height 24, w 24, same tint as the pill at rest, hover `"33"`; the pill gets `rounded_l(7)` and the segment `rounded_r(7)`, so the inner corners are square (`gpui-kit.d.ts:1464,1466`). It is built inline in `renderDetail` (runPill cannot make it), same click toggle and same availability while running as `main.js:913` today.
- **D3 Icon buttons with tooltips.** `iconButton` gets `.tooltip(tip)` (gpui-kit `tooltip`, `gpui-kit.d.ts:968-989`; it applies to the list's pin and clock buttons too, which is a hover-only gain). Detail icon buttons, right of the Run group: Schedule (`mods/dg-tasks/clock.svg`, tip `Reschedule` if `r.schedule` else `Schedule`, green `t.ansi2` when scheduled and not paused, else muted; only `manage`), Pause (`mods/dg-tasks/pause.svg`, tip `Resume` if paused else `Pause`, `t.accent` when paused else muted, a toggle like the pin; only when `r.schedule`), Pin (`WC + "pin.svg"`, tip `Unpin`/`Pin`, accent when pinned; only `manage`), Edit (`WC + "square-pen.svg"`, tip `Edit`; only `manage`), then a 1 px × 16 px `t.border` divider, then Delete. Tasks keeps its own `pause.svg` (a copy of `dg-status-bar/mods/dg-status-bar/icons/media-pause.svg`) so it does not depend on dg-status-bar being installed; other cross-mod icon paths here point at always-installed mods.
- **D4 Delete.** Not confirming: `iconButton("d-del", "mods/dg-tasks/trash.svg", "Delete", …, t.ansi1)`. Confirming (`this.deleting === r.id`): a pill with id `d-del`, `h(24).px(8).rounded(7)`, `bg(tint(t.ansi1, "1a"))`, text `t.ansi1`, 11 px trash icon plus "Confirm delete", hover `tint(t.ansi1, "33")`, `stop_propagation` on mouse down. Both call `this.remove(r, deleting, cx)`.
- **D5 Fields card.** One card `mx(8).my(3).px(10).py(4).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)` (the list card), one row per field, the same fields and conditions as `main.js:925-933`, each row `h_flex().py(5).gap(8).text_size(12)`: label `w(78)` dim, value `flex_1().min_w(0).truncate()`, rows after the first with `border_t(1).border_color(t.border)`. Schedule value `t.ansi2` when scheduled and not paused, `t.dim` when paused.
- **D6 Code card.** Caption via `this.section(…)`: `COMMAND`, `PROMPT`, or `STEPS` with the step count. Command/prompt: `mx(8).my(3).p(10).rounded(7).bg(t.background).border_1().border_color(t.border).text_size(12)` (upstream Quick Actions output box); a command uses `.font_family(settings().font_family ?? "JetBrains Mono")` (same call as `dg-file-view/mods/dg-file-view/main.js:444`) and `colored(…)` as now; a prompt keeps the UI font and `t.muted`. Set steps: one small card per step (`mx(8).my(2).px(8).py(6).gap(8).rounded(7)`, border, `bg(t.surface ?? t.raised)`). Step card: row 1 = an 18 px number badge (`rounded(5)`, `bg(t.raised)`, dim 10.5 px) with `i + 1`, a 13 px bare `kindIcon(..., small = true)` (for a deleted task `WC + "file-text.svg"` in `t.ansi1`), the name truncated (or 'task deleted' in `t.ansi1`, or 'prompt typed in the set' / 'command typed in the set' by kind), the dim `[id]`, and the condition chips right-aligned; row 2 = the `x.input` line, dim 11 px, truncated. Fallbacks '(no prompt)', '(no command)' and the empty steps text stay as in `main.js:938` today.
- **D7 History.** Caption `this.section("HISTORY", history.length, t)`. Rows inside one card (`mx(8).my(3).p(4)`, list card colours); Each row, the running row included, is `h_flex().id(`h-${key}`).h(26).px(6).gap(8).items_center().rounded(6).text_size(11.5).cursor_pointer().hover(bg t.hover)`, failed rows `bg(tint(t.ansi1, "14"))`; children: 6 px dot in the status colour (done `t.ansi2`, failed `t.ansi1`, else `t.dim`, as today), status word `w(52)` in that colour, info `flex_1().min_w(0).truncate()` muted (`error || reason || [late, branch]`), duration `w(40)` right-aligned dim (`duration(x.seconds)` when `x.seconds != null`, else empty), age `w(52)` right-aligned dim (`ago(at)`), then for a failed set step the retry pill `this.runPill(`retry-${key}`, false, …, `Retry from ${failedStep}`)`. Click opens the run as now. The running row comes first in the card with id `d-running`, a `t.working` dot, the text 'Running…', no click handler (as today). 'No runs yet.' (dim, inside the card) shows only when there is no history and the task is not running.
- **D8 Title.** `h_flex().px(14).pt(12).gap(10)`: `this.kindIcon(r, t)` (28 px tile in the status colour) and a column with the name (15 px semibold, `t.working` while running) over `this.meta("mods/dg-tasks/clock.svg", this.statusText(r))`, the list row's chip. Action row `h_flex().px(14).pt(10).pb(4).gap(2).items_center()`: Run group, `flex_1` spacer, icon buttons.
- **D9 Header.** Shared header keeps its tile, title and subtitle (the list's); only the back button becomes a quiet `chevron-left` icon button with tooltip `Back`. The `+` stays (Open question).
- **D10 Branch.** Same branch `feat/powertools-learnings`, one more commit (decided by the user: reuse this branch for everything).

## Alternatives considered

- Segmented "History / New tab" run target: needs a remembered choice and changes what one click on Run does; rejected by D1.
- Labelled buttons for the five actions: about 300 px of labels plus the Run group does not fit one row at the default 368 px panel (`plan-powertools-learnings` Manual step 1 width) [UNVERIFIED: Manual step 1], and the list already uses icon buttons.
- Meta chips for fields: `meta` caps at 200 px and drops the label; folder paths and permission need both.
- Upstream detail header (task tile and name in the header): duplicates the title row and breaks "header consistent with the list".
- Resume shown as a play icon: reads as Run; the toggle colour matches Pin.

## Non-goals

The form view, list rows (except the tooltip and the two lifted helpers), header `+`, keyboard navigation, history paging, any scheduler or store change.

## Risks

- Icon-only actions are found by hover label only (accepted, as in the list).
- History row at 368 px with the retry pill leaves little room for info; info truncates (accepted, failed sets only).

## Rollback

`git revert` the T1 commit, or `git checkout 8799112 -- dg-tasks/mods/dg-tasks/main.js dg-tasks/RECIPE.md` and delete `trash.svg`, `pause.svg`.

## Context

- Detail today: `dg-tasks/mods/dg-tasks/main.js:895-955` (bordered `this.button` for every action `:912-918`, flat run menu `:919-923`, `kv` rows `:900,924-933`, raised box `:942`, plain history `:943-954`).
- Helpers from `8799112`: `tint` `:71`, `KIND_ICON`/`WC` `:72-73`, `iconButton` `:627-633`, `runPill` `:635-643`, `segmented` `:645-652`, `meta` `:654-660`, `kindIcon` `:757-767`, list rows `:831-869`, list caption `:771-772`, `ago` `main.js:78`, `duration` `main.js:93`.
- Shared `button` `:612-617` stays for the form and the header `+`.
- Header `:725-736`; status colours `statusColor` `:745-749`.
- Upstream Quick Actions: back is an icon button and the header tile is status-tinted (`packages/quick-actions/mods/quick-actions/output.js:51-57`); output box `p(10).rounded(7).bg(t.background).border_1()` (`output.js:62`); status per run with colour and icon (`output.js:20-28`); buttons with icon and kind (`ui.js:16-25`).
- Tooltip API `dg-tasks/mods/dg-tasks/gpui-kit.d.ts:968-989`; `settings()` `~/.config/herdr-app/herdr.d.ts:440`.
- Consultants: none (strong planner, per planner rules); plan-review gives the second read.

## Task detail

### T1

1. `main.js:12`: add `settings` to the `herdr` import list.
2. `iconButton` (`:627-633`): comment becomes `// Quiet 24 px icon button: no border, hover background, \`tip\` as hover label.`; add `.tooltip(tip)` after `.id(id)`.
3. `runPill` (`:635-643`): signature `runPill(id, running, onClick, label = "Run")`, last `.child("Run")` becomes `.child(label)`.
4. Lift `section` from `renderList` to a method `section(label, n, t)` (same body); replace the three `section(` calls in `renderList` with `this.section(…, t)`.
5. Lift the `sub` expression of `taskRow` (`:852-853`) to `statusText(r)` returning the same string; `taskRow` uses `const sub = this.statusText(r);`.
6. `header` `:729`: `this.iconButton("back", WC + "chevron-left.svg", "Back", (cx) => { this.view = { kind: "list" }; this.form = null; cx.notify(); }, t.muted)`.
7. Rewrite `renderDetail` per D2-D8, keeping the first four lines (`ref`, `rows`, `r` lookup, "This task is gone.") and the `history`, `deleting`, `scheduledNow`, `manage` constants. Root: `v_flex().pb(10)`. Order: title (D8), action row (D2-D4, D8), run menu (D2), fields card (D5), code caption and card (D6), history caption and card (D7). Remove the `kv` const.
8. Create `trash.svg` (lucide trash-2, stroke `currentColor`):
   `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`
9. Create `pause.svg` (same as `dg-status-bar/mods/dg-status-bar/icons/media-pause.svg`):
   `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16" rx="1.2"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.2"/></svg>`
10. RECIPE: `:11` last sentence becomes "In the form and detail views a quiet `chevron-left` icon button (tooltip "Back") appears on the left and `+` is hidden."; `:22` Detail view paragraph rewritten to describe D2-D8 and must contain the words `code card`; `:53` add `settings` (code font); `:61` add `trash.svg`, `pause.svg` to the dg-tasks art and `chevron-left`, `chevron-down`, `square-pen` to the workspace-chrome list; mention that icon buttons carry a `tooltip`.
11. Run V1-V6.

Layout sketch (default panel width):

```text
[tile] Deploy docs                         
       (clock) Every morning · in 3h       
[> Run][v]               (clock)(||)(pin)(pen) | (trash)
  [ (>_) Run in new tab      terminal, not in History ]   <- only when open
+------------------------------------------------+
| Kind      Shell command                        |
| Folder    ~/src/site                           |
| Schedule  Every morning                        |
+------------------------------------------------+
COMMAND
+------------------------------------------------+
| npm run build && rsync ...       (mono, colour)|
+------------------------------------------------+
HISTORY 3
+------------------------------------------------+
| o done    branch x            12s     5m ago   |
| o failed  exit 1              3s      2h ago   |  <- red tint
+------------------------------------------------+
```

## Tests

- T1: no pure logic changes, so no new unit test (`n/a: render-only change; the toolkit has no headless render test in this repo`). Runs V1 (existing 10 bun tests plus `herdr-app check`), V2, V3 (regression), V4 (new look present incl. run-menu chevron, old buttons gone), V5 (every handler kept; edge: delete confirm id, run menu toggle, retry, 30-run cap), V6 (docs).

## Manual steps

1. Open Tasks at its default width; open a command task with a schedule and history, a prompt task, and a set with a failed run. Cards, pill, icons and history columns fit with no overflow, dark and light theme.
2. Click Run (label shows Running…), the chevron and Run in new tab, Schedule, Pause then Resume (icon turns accent), Pin, Edit, Delete then Confirm delete, Retry from a step, and a history row: each does what it did before this change.
3. Hover every icon button in the detail and in the list: a label appears.
4. Back chevron returns to the list from the detail and the form.

## Todo

- [x] T1 Detail restyle (V1, V2, V3, V4, V5, V6)
- [ ] T2 Verify and close (verify_plan.py)
- [ ] Manual steps 1-4 (live)

## As built at close

Planner: opus/high, 130911 tokens, explorers 4, follow-ups 0, consult 0, plan-review 0/5/- (round 2: 1 blocker, 2 majors fixed without re-review)

Deviations (validated by checks only, NOT tested live):
- The duration was dropped from the history info text, because it now has its own column.
- The Run pill and chevron segment joint (`rounded_l`/`rounded_r`) and the code card font (`settings().font_family`) are visual guesses; check them live.
- Person still to do: Manual steps (detail screen at default width, dark and light theme, handlers, hover labels).


## Baseline
```text
d665a2f80a7da84cbc249d81354f97054d24570d
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-tasks-detail-look.md
```
