# Plan: one panel frame, set on the Style page

Status: checks pass (V1, V2, V3, V4, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

Every side panel (Spaces, Explorer, PRs, Tasks, Inbox, Skills) and the rail draw the same frame from one shared helper. The Style page sets the frame, fill and corners, and every panel follows at once.

## Approach

```mermaid
flowchart LR
  S[Settings: Style page] -- frame, surface, corners --> K{{shared style value}}
  K --> P["panel() in the shared look file"]
  P --> A[Explorer, PRs, Inbox, Skills, Tasks: whole card]
  P --> R[rail: whole card]
  P --> B[Spaces header: top part] & L[Spaces list: middle part] & G[Agents: bottom part]
```

- One `panel()` helper draws the fill, line and corners; each panel calls it at its root. Alternative, keep each panel's hand-written frame: it cannot follow a setting.
- Surface offers only theme colour names, so the fill always follows the theme. Alternative, a free colour: breaks the theme.
- The Spaces panel stays three blocks; each draws its part of one card, with no layout change. Alternative, merge the three mods into one: large rewrite of Agents. Alternative, paint the card from the layout at run time: that writes the layout file, which you ruled out.
- Tasks and Agents get a copy of the shared look file.

## Steps

- T1 Shared look gains Frame, Surface and `panel()`; copies and tests
- T2 Style page gets Frame and Surface rows
- T3 Every panel, the Spaces card parts and the rail use `panel()`

## Tests

- V1 Look copies identical in nine mods; panel and style rules unit-tested.
- V2 Style page saves Frame and Surface; earlier Settings checks still hold.
- V3 Every panel root uses `panel()`; no hand-drawn frame or chrome fill left.
- V4 Every touched suite and mod check passes.
- Manual: with no style chosen, the five card panels look as before; Spaces and the rail are cards.
- Manual: Frame, Surface and Corners change every panel and the rail at once, and Surface follows a theme switch.
- Manual: the Spaces card shows no seam or gap between header, list and agents.
- Manual: the rail's selection bar and badges sit inside its card line.

## Risks

- Whether Herdr draws a gap or line between the Spaces blocks is unverified (Z-M1); fallback: three whole cards.
- Fields and rows that paint their own background keep it when Surface is not Background (out of scope).
- The rail loses 2 px of inner width.

## Open questions

- Gate: the uncommitted rail git tabs work edits the same files (shared look file, rail, Explorer, PRs, Agents). Start only after it is committed? Recommended: yes.
- Defaults: Frame Card, Surface Background (today's card look; Spaces and the rail change from chrome to background). Default: yes.
- The rail draws the card too, not only the fill? Default: yes.
- Spaces as one card in three parts, not three separate cards? Default: one card.
- Z-M1: The one-card Spaces design assumes Herdr draws no gap or line between `brand`, `spaces` and `agents` ([UNVERIFIED], first seen at Manual M4). Probe it before T3 or make three stacked cards the default? Default: keep one card, M4 checks it, fallback (c) three whole cards is in Risks.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*` with `mod.json` and `main.js`, which loads files only from its own folder; look file = `look.js`, the shared UI helpers (source `dg-changes/mods/dg-changes/look.js`, byte copies in the holders); holders = the mods with a look.js copy: dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces, dg-nav, dg-workspace-chrome (today) plus dg-tasks and dg-agents (new); `shared(key)` / `setShared(key, value)` = Herdr's cross-mod values, every mod re-renders when one is set (`~/.config/herdr-app/AGENTS.md:1489`); `style.settings` = the shared key holding the Style page's choices, set by dg-settings and seeded by dg-nav (plan-rail-style Decision 5); `styleOf(raw)` / `style()` = the look.js functions that turn `style.settings` into resolved values (plan-rail-style Decision 1); `panel(t, { id, part })` = the new look.js helper drawing a panel's root frame; `surface(t)` = the new look.js helper returning the theme colour picked as Surface; part = which piece of one card a block draws: `whole`, `top`, `middle`, `bottom`; Frame = the new style key `frame` (`card` or `flat`); Surface = the new style key `surface` (a theme colour name); `theme()` = Herdr's colour table (`t.background`, `t.chrome`, `t.surface`, `t.raised`, `t.border`, ...); Style page = the Settings section `style` (dg-settings); card chain = the hand-written root `.rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border)`; rail = the 44 px icon column drawn by dg-nav; brand = the layout block on top of the Spaces side panel, drawn by dg-workspace-chrome; Spaces card = the brand, `spaces` (dg-spaces) and `agents` (dg-agents) blocks of the layout column `spaces` (`setup/main-folders.json:53-96`); side panel = a panel in the side bar stack `sidebar-body`; `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; gpui-kit / gpui-base = Herdr's UI element libraries (unresolvable outside Herdr, tests mock them); RECIPE.md = a mod's how-it-is-built doc; `./install.sh` = the repo script that links every mod into `~/.config/herdr-app/mods`; `layout.set` = Herdr's command that replaces the layout tree; plan stems (plan-rail-style, plan-rail-git-tabs, plan-spaces-picker, plan-workflow-canvas, plan-exec-limit, plan-settings-rework, plan-openbot-rail, plan-visual-polish-explorer-skills-inbox and the others named in Prerequisites) = files `docs/tasks/<stem>.md`. Panel to mod: Explorer = dg-changes; PRs = dg-prs; Inbox = dg-inbox; Skills = dg-skills; Tasks = dg-tasks; Spaces = three layout blocks: brand = dg-workspace-chrome (top), spaces = dg-spaces (middle), agents = dg-agents (bottom); rail = dg-nav. Style page keys from plan-rail-style (`docs/tasks/plan-rail-style.md`, implemented at 092d260): Corners = Square / Soft / Round, radius factor 0 / 1 / 1.5 (card radius 0 / 10 / 15 px); Density = compact / default / comfortable, header height 38 / 46 / 52 px; Header = tile with subtitle or plain title; Accent = the theme's or a custom hex written to Herdr's settings `colors.accent`.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (the work joins its open PR). Changed ranges at `092d260` (workers find each by its text; line numbers are a guide):

- T1: `dg-changes/mods/dg-changes/look.js:1-32` (header comment `:1-8`, constants `:14-20`, `styleOf` `:22-29`) plus two new exports after `style` (`:32`), behaviour change: yes. The seven holder copies replaced whole by the new source; new copies `dg-tasks/mods/dg-tasks/look.js`, `dg-agents/mods/dg-agents/look.js`. `dg-changes/tests/look-copies.test.js:1`, `:8`, `:15`; `dg-changes/tests/look-style.test.js:1-8` (mocks) plus new tests; `dg-changes/RECIPE.md:59` (a sentence appended). Behaviour change: yes.
- T2: `dg-settings/mods/dg-settings/style.js:3-15` (`cleanStyle` and its lists); `dg-settings/mods/dg-settings/main.js:1025-1029` (group "Panels" of `styleTab`, two rows added); `dg-settings/tests/style.test.mjs` (cases added); `dg-settings/README.md:41`; `dg-settings/RECIPE.md:27`. Behaviour change: yes (docs: no).
- T3: the root of `render` in `dg-changes/mods/dg-changes/main.js:1376-1385` and import `:16`; `dg-prs/mods/dg-prs/main.js:279-286` and `:8`; `dg-inbox/mods/dg-inbox/main.js:603` and `:15`; `dg-skills/mods/dg-skills/main.js:724-725` and `:11`; `dg-tasks/mods/dg-tasks/main.js:604-605` and a new import after `:10`; `dg-spaces/mods/dg-spaces/main.js:1864` and `:16`; `dg-agents/mods/dg-agents/main.js:594-599`, `:330`, `:368`, `:544` and a new import after `:8`; `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:4`, `:45`, `:56`, `:58`; `dg-nav/mods/dg-nav/main.js:15`, `:92`, `:103`, `:124`; `dg-agents/RECIPE.md:11`; `dg-spaces/RECIPE.md:9`; `dg-nav/RECIPE.md:7`; `dg-workspace-chrome/RECIPE.md:9`. Behaviour change: yes (docs: no).
- Not touched: the layout files (`setup/main-folders.json`, `dg-workbench-layout/layouts/dg-workbench-layout.json`), the other `.rounded(` calls in mods (315 outside look.js, `rg -c '\.rounded\(' dg-*/mods --glob '*.js' | grep -v look.js`, 2026-12-11), inner fields and rows that paint their own background, dg-dashboard, dg-usage, dg-file-view, the Settings dialog's own frame.

Prerequisites: HEAD `973a8e5` (`git rev-parse --short HEAD`, 2026-12-11, at the end of planning; planning started at `092d260`). `git status --short` (2026-12-11, end of planning): plan-rail-git-tabs is being implemented in the working tree, uncommitted (Gate). Owned paths shown modified (M) by that work: every look.js copy (`dg-changes`, `dg-inbox`, `dg-nav`, `dg-prs`, `dg-settings`, `dg-skills`, `dg-spaces`, `dg-workspace-chrome`; `segmented` gains `badge`, the eight copies still share one md5), `dg-changes/mods/dg-changes/main.js`, `dg-prs/mods/dg-prs/main.js`, `dg-nav/mods/dg-nav/main.js`, `dg-agents/mods/dg-agents/main.js`, `dg-changes/RECIPE.md`, `dg-agents/RECIPE.md`; also `setup/main-folders.json` (the `tabs` block moves; the Spaces column `:53-96` is unchanged). The other owned paths are clean; `dg-tasks/mods/dg-tasks/look.js` and `dg-agents/mods/dg-agents/look.js` do not exist (`ls`, 2026-12-11). On that tree every Decision still holds (re-checked 2026-12-11): one card chain each in dg-changes (`:1387-1397`) and dg-prs (`:279-288`), the rail root `:158` with `bg(t.chrome)` and cells `w(44)` at `:123`, `:134`, dg-nav's look.js import `:17`, the dg-agents root `:601-605` and dot rings `:337`, `:375`, `:551`, `dg-changes/RECIPE.md:60` (Shared look). Line numbers in Scope are at `092d260`; workers find each range by its text. Tools on PATH: `bun` 1.3.11, `herdr-app`, `rg`, `cmp`, `python3` (`which`, 2026-12-11). Baseline (planner, 2026-12-11, taken at `092d260` while the rail git tabs edits may already have been landing; re-run V4 once the Gate clears), `bun test <mod>/tests` pass/fail: dg-changes 120/0, dg-settings 22/0, dg-spaces 36/0, dg-nav 40/0, dg-inbox 49/0, dg-prs 15/0, dg-skills 50/0, dg-tasks 10/0, dg-agents 15/0; `herdr-app check` passes for dg-changes, dg-settings, dg-spaces, dg-nav, dg-inbox, dg-prs, dg-skills, dg-workspace-chrome, dg-tasks, dg-agents; the eight look.js copies share one md5 (`md5sum`, 2026-12-11). Open plans that name owned paths (another plan's checks are written `its check #n`): (1) `plan-rail-style` (checks pass, Manual M1-M5 open, not archived) owns every look.js copy, `dg-changes/tests/look-copies.test.js`, `look-style.test.js`, `dg-settings/mods/dg-settings/main.js`, `style.js`, `style.test.mjs`, the dg-settings README and RECIPE, `dg-nav/mods/dg-nav/main.js`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`; it pins in look.js `shared("style.settings")`, `export function styleOf`, `export const style`, no `\.rounded\([0-9]`, no `\.h\((46|28|24|22)\)`, `o\.menu\(cx\)`, `bg\(o\.dot\)`, `Spaces \(dg-spaces\)` (#1); the Style page ids, `segmented(t, "st-style-corners"` and the forbidden dg-settings method names (#2); in dg-nav `style().headerH`, `frame/welcome/herdr.png`, no `toggle-split|nav\.json|nav\.model|renameSection`; in dg-workspace-chrome `header(t, {`, `layers.svg`, `"layout.resize", { id: "brand"`, `dg-nav.toggle-side`, no `herdr.png` (#3). This plan keeps every pin; V1, V2 and V3 repeat them. Run its Manual M1-M5 together with this plan's. (2) `plan-rail-git-tabs` (status line still draft; its edits are in the working tree, uncommitted, Gate) edits look.js (`iconButton` badge) and its seven copies, `dg-nav/mods/dg-nav/main.js` (rail items), `dg-changes`, `dg-prs`, `dg-skills` `main.js` and `look-copies.test.js`; its check #2 runs `cmp` over seven holders and pins `rounded(s.r(7))` in look.js. This plan runs second: T1 starts from its look.js (keeping `badge`, `rounded(s.r(7))`), T3 from its dg-nav, dg-changes, dg-prs and dg-agents `main.js`; its check #2 still passes with nine identical copies. (3) `plan-spaces-picker` (draft, waiting for its Gate) owns every look.js copy, `dg-spaces`, `dg-agents`, `dg-workspace-chrome` `main.js` and `dg-changes/RECIPE.md`; its checks #1, #2 pin the same look.js strings as (1) and `dg-prs, dg-settings and dg-spaces, checked` in `dg-changes/RECIPE.md`: kept (V1). (4) `plan-workflow-canvas` (draft) rewrites the dg-tasks header (`dg-tasks/mods/dg-tasks/main.js:738-750`); this plan changes only the root at `:604-605` and adds one import. (5) `plan-exec-limit` (draft) owns `dg-changes`, `dg-inbox`, `dg-prs`, `dg-spaces`, `dg-tasks` `main.js`, `dg-changes/RECIPE.md`, `dg-spaces/RECIPE.md` and `look-copies.test.js` (other lines: exec calls, a Watch out bullet). (6) `plan-settings-rework` (checks pass) pins in `dg-settings/mods/dg-settings/main.js` forbidden method names (#3), section ids (#4), `header\(t, \{` and `segmented\(t, "st-sidebar"` (#7); V2 repeats #3. (7) `plan-visual-polish-explorer-skills-inbox` (checks pass) runs `look-copies.test.js` (#1) and pins dg-inbox `main.js` strings (#13) that T3 does not touch. (8) `plan-openbot-rail`, `plan-machine-follow`, `plan-machine-chips`, `plan-tasks-detail-look`, `plan-perf-resources`, `plan-powertools-learnings`, `plan-quick-open-files-tab`, `plan-session-hibernate`, `plan-session-restore`, `plan-project-search`, `plan-unify-files-changes`, `plan-orca-top5` name these `main.js`, README or RECIPE files for other lines; none of their checks pins a card chain, `t.chrome` or a rail width (`grep '^V[0-9]+:' docs/tasks/plan-*.md`, 2026-12-11).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 look.js: `frame` and `surface` in `styleOf`, exports `surface(t)` and `panel(t, { id, part })`; copies to nine holders (dg-tasks, dg-agents new); copy test and style test extended; RECIPE sentence | medium | mid | Modify `dg-changes/mods/dg-changes/look.js`; Modify `dg-skills/mods/dg-skills/look.js`; Modify `dg-inbox/mods/dg-inbox/look.js`; Modify `dg-prs/mods/dg-prs/look.js`; Modify `dg-settings/mods/dg-settings/look.js`; Modify `dg-spaces/mods/dg-spaces/look.js`; Modify `dg-nav/mods/dg-nav/look.js`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`; Create `dg-tasks/mods/dg-tasks/look.js`; Create `dg-agents/mods/dg-agents/look.js`; Modify `dg-changes/tests/look-copies.test.js`; Modify `dg-changes/tests/look-style.test.js`; Modify `dg-changes/RECIPE.md` | - | 1 | V1 |
| T2 Style page: Frame and Surface rows; `cleanStyle` keeps both; tests; README and RECIPE | low | mid | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/mods/dg-settings/style.js`; Modify `dg-settings/tests/style.test.mjs`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | T1 | 2 | V2, V4 |
| T3 Panel roots call `panel()`: Explorer, PRs, Inbox, Skills, Tasks (whole), brand (top), Spaces list (middle), Agents (bottom), rail (whole, full-width rows); every `t.chrome` in those four mods becomes `surface(t)`; docs | medium | mid | Modify `dg-changes/mods/dg-changes/main.js`; Modify `dg-prs/mods/dg-prs/main.js`; Modify `dg-inbox/mods/dg-inbox/main.js`; Modify `dg-skills/mods/dg-skills/main.js`; Modify `dg-tasks/mods/dg-tasks/main.js`; Modify `dg-spaces/mods/dg-spaces/main.js`; Modify `dg-agents/mods/dg-agents/main.js`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`; Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-agents/RECIPE.md`; Modify `dg-spaces/RECIPE.md`; Modify `dg-nav/RECIPE.md`; Modify `dg-workspace-chrome/RECIPE.md` | T1 | 2 | V3, V4 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-panel-style.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-panel-style.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: group 1 (T1), group 2 (T2 and T3 in parallel; owns are disjoint), group 3 (T4).

## Checks

```verify
V1: bun test dg-changes/tests/look-copies.test.js dg-changes/tests/look-style.test.js dg-settings/tests/look-copy.test.mjs dg-spaces/tests/look-copy.test.mjs && for m in dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome dg-tasks dg-agents; do cmp -s $m/mods/$m/look.js dg-changes/mods/dg-changes/look.js || exit 1; done && F=dg-changes/mods/dg-changes/look.js && rg -qF 'export function panel(t, { id, part = "whole" } = {})' $F && rg -qF 'export const surface = (t) =>' $F && rg -qF '"raised"' $F && rg -qF 'rounded_t(' $F && rg -qF 'rounded_b(' $F && rg -qF 'shared("style.settings")' $F && rg -qF 'export function styleOf' $F && rg -qF 'export const style' $F && ! rg -q '\.rounded\([0-9]' $F && ! rg -q '\.h\((46|28|24|22)\)' $F && ! rg -q '"#[0-9a-fA-F]{3,8}"' $F && rg -q 'o\.menu\(cx\)' $F && rg -q 'bg\(o\.dot\)' $F && rg -q 'Spaces \(dg-spaces\)' $F && T=dg-changes/tests/look-copies.test.js && rg -qF '"dg-tasks"' $T && rg -qF '"dg-agents"' $T && rg -qF '"panel"' $T && rg -qF '"surface"' $T && rg -q 'dg-prs, dg-settings and dg-spaces, checked' dg-changes/RECIPE.md && rg -qF 'panel(t' dg-changes/RECIPE.md && for m in dg-changes dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome dg-tasks dg-agents; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
V2: bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && F=dg-settings/mods/dg-settings/main.js && rg -q 'segmented\(t, "st-style-frame"' $F && rg -q 'segmented\(t, "st-style-surface"' $F && rg -qF 'pick("frame")' $F && rg -qF 'pick("surface")' $F && rg -qF 'dot: t.raised' $F && rg -q 'segmented\(t, "st-style-corners"' $F && rg -q 'segmented\(t, "st-style-accent"' $F && rg -qF 'id: "style"' $F && ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' $F && ! rg -q 'option_as_alt|telemetry\(\)|app\.zoom_in|"machine", "ls"|settings\(\)|layout\.switch|app\.theme' $F && S=dg-settings/mods/dg-settings/style.js && rg -qF '"raised"' $S && rg -qF 'raw.frame' $S && rg -qF 'raw.surface' $S && rg -qF 'surface' dg-settings/tests/style.test.mjs && rg -qF 'Frame' dg-settings/README.md && rg -qF 'Surface' dg-settings/README.md && rg -qF 'Frame' dg-settings/RECIPE.md && rg -qF 'Surface' dg-settings/RECIPE.md
V3: bun test dg-changes/tests dg-prs/tests dg-inbox/tests dg-skills/tests dg-tasks/tests dg-spaces/tests dg-agents/tests dg-nav/tests && for m in dg-changes dg-prs dg-inbox dg-skills dg-tasks dg-spaces dg-agents dg-nav dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done && ! rg -qU 'rounded\(10\)\s*\.overflow_hidden\(\)\s*\.bg\(t\.background\)' dg-changes/mods/dg-changes/main.js dg-prs/mods/dg-prs/main.js dg-inbox/mods/dg-inbox/main.js dg-skills/mods/dg-skills/main.js dg-tasks/mods/dg-tasks/main.js && for m in dg-changes dg-prs dg-inbox dg-skills dg-spaces dg-nav dg-workspace-chrome; do rg -q 'import \{[^}]*\bpanel\b[^}]*\} from "\./look\.js"' $m/mods/$m/main.js || exit 1; done && rg -qF 'import { panel } from "./look.js";' dg-tasks/mods/dg-tasks/main.js && rg -qF 'import { panel, surface } from "./look.js";' dg-agents/mods/dg-agents/main.js && rg -qF 'panel(t, { id: "changes-tabs" })' dg-changes/mods/dg-changes/main.js && rg -qF 'panel(t, { id: "prs-panel" })' dg-prs/mods/dg-prs/main.js && rg -qF 'return panel(t).text_color(t.foreground).text_size(13)' dg-inbox/mods/dg-inbox/main.js && rg -qF 'panel(t, { id: "loadout" })' dg-skills/mods/dg-skills/main.js && rg -qF 'panel(t, { id: "tasks" })' dg-tasks/mods/dg-tasks/main.js && rg -qF 'panel(t, { part: "top" })' dg-workspace-chrome/mods/dg-workspace-chrome/main.js && rg -qF 'panel(t, { part: "middle" })' dg-spaces/mods/dg-spaces/main.js && rg -qF 'panel(t, { part: "bottom" })' dg-agents/mods/dg-agents/main.js && rg -qF 'panel(t, { id: "rail" })' dg-nav/mods/dg-nav/main.js && ! rg -qF 't.chrome' dg-spaces/mods/dg-spaces/main.js dg-agents/mods/dg-agents/main.js dg-nav/mods/dg-nav/main.js dg-workspace-chrome/mods/dg-workspace-chrome/main.js && ! rg -qF '.w(44)' dg-nav/mods/dg-nav/main.js && [ "$(rg -c '\.w_full\(\)\.h\(40\)' dg-nav/mods/dg-nav/main.js)" -ge 2 ] && N=dg-nav/mods/dg-nav/main.js && rg -qF 'style().headerH' $N && rg -qF 'frame/welcome/herdr.png' $N && ! rg -q 'toggle-split|nav\.json|nav\.model|renameSection' $N && C=dg-workspace-chrome/mods/dg-workspace-chrome/main.js && rg -qF 'header(t, {' $C && rg -qF 'layers.svg' $C && rg -qF '"layout.resize", { id: "brand"' $C && rg -qF 'dg-nav.toggle-side' $C && ! rg -qF 'herdr.png' $C && ! rg -qF 't.chrome' dg-agents/RECIPE.md dg-spaces/RECIPE.md dg-nav/RECIPE.md && rg -qF 'panel(t' dg-agents/RECIPE.md && rg -qF 'panel(t' dg-spaces/RECIPE.md && rg -qF 'panel(t' dg-nav/RECIPE.md
V4: bun test dg-changes/tests dg-settings/tests dg-spaces/tests dg-nav/tests dg-inbox/tests dg-prs/tests dg-skills/tests dg-tasks/tests dg-agents/tests && for m in dg-changes dg-settings dg-spaces dg-nav dg-inbox dg-prs dg-skills dg-workspace-chrome dg-tasks dg-agents; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
```

User decisions (2026-12-11, in chat): 1 every panel in a card, same pattern for all, Spaces included; 2 everything configurable from Settings > Style, and the surface colour is always a token of the current theme, never a hard-coded colour; 3 one shared `panel()` helper in look.js draws the card (surface, border, radius from Corners) for every panel; 4 new Style options Frame (card, flat) and Surface (theme token), plus the existing Corners, Density, Header, Accent; 5 the earlier static layout experiment (`background`/`border`/`radius` on the `spaces` column) is discarded; the layout JSON does not paint the card.

## Decisions

1. **look.js gains Frame, Surface, `surface()` and `panel()`** (user decisions 2-4). In `dg-changes/mods/dg-changes/look.js`, after `HEADERS`:
   ```js
   const FRAMES = ["card", "flat"];
   const SURFACES = ["background", "chrome", "surface", "raised"];
   ```
   `styleOf` adds `const frame = FRAMES.includes(o.frame) ? o.frame : "card";` and `const surface = SURFACES.includes(o.surface) ? o.surface : "background";` and returns `{ corners, density, header, frame, surface, ...DENSITY[density], r }`. After `style`:
   ```js
   /** The theme colour every panel is filled with: the Style page's Surface (background by default). */
   export const surface = (t) => t[style().surface] ?? t.background;

   /** The root of every panel: a full-size column filled with surface(t). Frame "card" adds a 1 px t.border line,
    *  the Corners radius (10 by default) and clips its children. `id` sets the element id. `part` draws one piece of a
    *  card shared by stacked layout blocks: "top" (no bottom line, top corners), "middle" (side lines only),
    *  "bottom" (no top line, bottom corners); "whole" by default. */
   export function panel(t, { id, part = "whole" } = {}) {
     const s = style(), r = s.r(10);
     return (id ? v_flex().id(id) : v_flex()).size_full().min_h(0).bg(t[s.surface] ?? t.background)
       .when(s.frame === "card", (el) => el.overflow_hidden().border_color(t.border).border_l(1).border_r(1)
         .when(part === "whole" || part === "top", (e) => e.border_t(1))
         .when(part === "whole" || part === "bottom", (e) => e.border_b(1))
         .when(part === "whole", (e) => e.rounded(r))
         .when(part === "top", (e) => e.rounded_t(r))
         .when(part === "bottom", (e) => e.rounded_b(r)));
   }
   ```
   The theme names are Herdr's (`dg-changes/mods/dg-changes/gpui-kit.d.ts:22731-22736`: background "the terminals'", surface, canvas "behind cards", chrome "sidebars and bars", popover, raised; `~/.config/herdr-app/AGENTS.md:1410-1412`). `canvas` and `popover` are not offered: canvas is what sits behind cards, popover is for floating menus. `border_l/r/t/b(px)`, `rounded_t/_b(px)` exist (`gpui-kit.d.ts:1372-1380`, `:1458`, `:1468`); `.id` is applied first because every panel in the repo calls it right after `v_flex()` (`rg '\.(size_full|min_h\(0\))\.id\('` finds none, 2026-12-11). With no `style.settings`, a whole panel draws exactly today's card chain (`border_l+r+t+b(1)` = `border_1()`, `r(10)` = 10). The header comment gets "frame and surface" in its list of what `style()` gives and names the nine holders (keeping `Spaces (dg-spaces)`).
2. **Two more holders.** dg-tasks and dg-agents get byte copies (neither imports look.js today, `dg-tasks/mods/dg-tasks/main.js:9-12`, `dg-agents/mods/dg-agents/main.js:3-8`). Each imports only what it uses, so their own `header` names do not clash (dg-agents has a local `header(g)`, `main.js:~575`).
3. **Spaces: one card in three parts** (the open design question). The Spaces column is three layout blocks, each a separate mod (`setup/main-folders.json:53-96`: `brand` 46 px dg-workspace-chrome, then column `sidebar-lists` with `spaces` dg-spaces and `agents` dg-agents, no `gap`, `padding` or `divider` set). dg-workspace-chrome draws `panel(t, { part: "top" })`, dg-spaces `panel(t, { part: "middle" })`, dg-agents `panel(t, { part: "bottom" })`; together they read as one card. dg-agents keeps its own `border_t(1)` (`main.js:598`) as the line between list and agents inside the card. No layout change, no merge. Evidence and rejected options in Alternatives considered. That no gap or line is drawn between the blocks is [UNVERIFIED] (Herdr docs describe `divider` per row/column, `AGENTS.md:302`, and this column sets none); Manual M4 checks it; fallback in Risks. dg-agents draws its own `border_t(1)` only when its part is `bottom`; with `whole` (fallback) or flat Frame the `panel()` line is the only one, so the two never double. In flat Frame the line between the list and Agents stays (it is the `bottom` part's own `border_t`).
4. **Five panels: the card chain becomes `panel()`.** Each root keeps every call after the card chain. Exact new starts: dg-changes `return panel(t, { id: "changes-tabs" })` then `.text_color(t.foreground)` ... (drops `v_flex().id(...).size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background).border_1().border_color(t.border)`); dg-prs `return panel(t, { id: "prs-panel" })`; dg-inbox `return panel(t).text_color(t.foreground).text_size(13)`; dg-skills `return panel(t, { id: "loadout" }).text_color(t.foreground).text_size(13)`; dg-tasks `return panel(t, { id: "tasks" }).text_color(t.foreground).text_size(13).track_focus(this.handle)`. Imports: `panel` added to the existing look.js import of dg-changes, dg-prs, dg-inbox, dg-skills; dg-tasks gets `import { panel } from "./look.js";` after its `herdr` import.
5. **Spaces mods and the rail drop `t.chrome`** (user decision 2: the fill is the Surface token). dg-spaces `:1864` `v_flex().size_full().min_h(0).bg(t.chrome)` → `panel(t, { part: "middle" })`, import adds `panel`. dg-agents `:594-597` `v_flex().size_full().min_h(0).bg(t.chrome)` → `panel(t, { part: "bottom" })`; the three dot rings `border_color(... : t.chrome)` (`:330`, `:368`, `:544`) → `surface(t)` so they blend with the fill; import `{ panel, surface }`. dg-workspace-chrome: header branch `v_flex().size_full().bg(t.chrome)` (`:58`) → `panel(t, { part: "top" })`; the collapsed row (`:56`) and the footer branch (`:45`, not in the layout) → `bg(surface(t))`; import adds `panel, surface`. The brand resize (plan-rail-style Decision 8) stays. The collapsed row (`narrow()`, under 160 px) is unreachable in dg-workbench-layout (the sidebar's min is 220), so it only takes `bg(surface(t))` and is not given a card; the three parts draw as in the wide state.
6. **Rail.** `dg-nav/mods/dg-nav/main.js:124` `v_flex().id("rail").size_full().pb(8).items_center().bg(t.chrome).text_size(13)` → `panel(t, { id: "rail" }).pb(8).items_center().text_size(13)`; import `{ style, panel }`. The icon cells `w(44)` (`:92`, `:103`) become `w_full()`, so a card's 1 px side lines do not clip the selection bar (`left(0)`, `:98`). The logo row keeps `h(style().headerH)`.
7. **Style page rows** (dg-settings). In `styleTab`, group "Panels", after "Header": `this.row(t, "Frame", "Card draws a line and rounded corners around every panel; Flat fills it edge to edge.", segmented(t, "st-style-frame", [{ value: "card", label: "Card" }, { value: "flat", label: "Flat" }], cur.frame, pick("frame")))` and `this.row(t, "Surface", "The theme colour every panel is filled with; it changes with the theme.", segmented(t, "st-style-surface", [{ value: "background", label: "Background", dot: t.background }, { value: "chrome", label: "Chrome", dot: t.chrome }, { value: "surface", label: "Surface", dot: t.surface }, { value: "raised", label: "Raised", dot: t.raised }], cur.surface, pick("surface")))`. The `dot` shows each token's colour in the current theme (look.js `segmented` draws it, `look.js:93`). `style.js` adds `const FRAMES = ["card", "flat"]; const SURFACES = ["background", "chrome", "surface", "raised"];` and in `cleanStyle`: `if (FRAMES.includes(raw.frame)) out.frame = raw.frame; if (SURFACES.includes(raw.surface)) out.surface = raw.surface;`. Saving and publishing reuse `updateStyleSettings` unchanged.
8. **Defaults Frame `card`, Surface `background`**: the five card panels keep today's look; Spaces and the rail move from chrome to background (user decision 1). Open question 1.
9. **Copy test.** `look-copies.test.js`: loop list adds `"dg-tasks", "dg-agents"`; names list adds `"panel", "surface"`; the header comment lists the nine holders.

## Alternatives considered

- (a) One mod draws the whole Spaces panel: dg-agents (alerts, machine io, its own state and 15 tests) would move into dg-spaces, or the layout would lose a block in two layout files, and `dg-nav/tests/layout.test.mjs:63` pins `sidebar-lists` children. Large blast radius for a frame.
- (b) dg-nav paints the layout nodes at run time: `layout.set` on a personal layout writes the tree into the layout file (`AGENTS.md:445-449`), which is painting the layout JSON (user decision 5); an option's `set` block can change `background`, `border`, `radius` (`AGENTS.md:429-435`) but must be declared in the layout file per value, so it cannot follow a free setting; and each mod fills its block with its own background, so node paint would show only at the edges.
- (c) Three stacked cards: needs a gap (layout JSON or a margin in each mod) and looks unlike every other panel, whose header sits inside one card. Kept as the fallback (Risks).
- Surface as a free hex: breaks user decision 2. `canvas` as a Surface: it is the colour behind cards (`gpui-kit.d.ts:22731`).
- A `panel()` per mod: user decision 3.
- An outer margin around cards: not asked; today's cards sit flush in the side bar.

## Non-goals

- The other 315 hand-written `.rounded(` calls (source in Scope), inner fields, rows and sticky headers that paint `t.background` themselves (`bg(t.background)` outside look.js: dg-changes 7, dg-prs 2, dg-inbox 2, dg-skills 1, dg-tasks 7, dg-spaces 2; `rg -c`, 2026-12-11).
- dg-dashboard, dg-usage, dg-file-view, the Settings dialog frame, Herdr's built-in panels.
- Layout files, gaps, margins, shadows.

## Risks

- Spaces seam [UNVERIFIED] (Decision 3): if Herdr draws a gap or a line between `brand`, `spaces` and `agents`, or a person hides the `agents` block (no code in the repo does; `rg 'layout\.(toggle|hide|show)'`, 2026-12-11) so the card has no bottom, switch the three `part` values to `"whole"` (three stacked cards, alternative (c)). One word per mod.
- Inner backgrounds (Non-goals) differ from the fill when Surface is not Background; Manual M3 looks.
- Rail card: 2 px less inner width; icon cells become full width (Decision 6). Manual M5.
- Merges with plan-rail-git-tabs, plan-spaces-picker, plan-workflow-canvas, plan-exec-limit (Prerequisites 2-5).

## Rollback

Revert the commits of groups 1 and 2. Leftover `frame` and `surface` keys in `~/.config/herdr-app/data/style/settings.json` are ignored by the old `styleOf` and dropped by the old `cleanStyle` on the next save.

## Context

- Card chains: `dg-changes/mods/dg-changes/main.js:1376-1385`, `dg-prs/mods/dg-prs/main.js:279-286`, `dg-inbox/mods/dg-inbox/main.js:603`, `dg-skills/mods/dg-skills/main.js:724-725`, `dg-tasks/mods/dg-tasks/main.js:604-605`; `rg -cU 'rounded\(10\)\s*\.overflow_hidden\(\)\s*\.bg\(t\.background\)'` finds exactly one in each (2026-12-11).
- Chrome fills: `dg-spaces/mods/dg-spaces/main.js:1864`, `dg-agents/mods/dg-agents/main.js:594-599` (and dot rings `:330`, `:368`, `:544`), `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:45`, `:56`, `:58`, `dg-nav/mods/dg-nav/main.js:124` (`rg 't\.chrome'`, 2026-12-11); rail cells `dg-nav/mods/dg-nav/main.js:92`, `:103`, bar `:98`.
- Layout: `setup/main-folders.json:14` (root `canvas`), `:19-22` (root divider), `:25-35` (rail 44 px), `:37-46` (sidebar `chrome`), `:53-96` (Spaces column), `:98-125` (Explorer, PRs, Tasks, Inbox blocks).
- look.js today: `:14-20` constants, `:22-29` `styleOf`, `:32` `style`, `:93` segmented dot. Settings: `dg-settings/mods/dg-settings/style.js:3-15`, `main.js:1020-1029` (`styleTab`), `:969` (`updateStyleSettings`).
- Herdr: `~/.config/herdr-app/AGENTS.md:276-281` (node paint, corners), `:302` (row/column gap, divider), `:350` (layout colours are theme names), `:429-449` (option `set`, `layout.set` writes the file), `:886` (layout commands), `:1410-1412` (theme names), `:1489` (shared re-renders).
- Consultants: none; the planner runs on the strong tier, which consults nobody. Explorers: 6 started (cheap tier); explorer 2 (theme names) never replied, so the theme names were read directly at `gpui-kit.d.ts:22731-22736`. Decision facts re-read directly.

## Task detail

### T1 look.js
1. Edit `dg-changes/mods/dg-changes/look.js` per Decision 1. Keep the strings `o.menu(cx)`, `bg(o.dot)`, `Spaces (dg-spaces)`; write no `.rounded(<digit>` and no quoted hex colour.
2. `for m in dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome dg-tasks dg-agents; do cp dg-changes/mods/dg-changes/look.js $m/mods/$m/look.js; done`.
3. `look-copies.test.js` per Decision 9.
4. `look-style.test.js`: replace the `gpui-base` mock with a recorder: `v_flex` returns a chain object whose every method pushes `[name, ...args]` into a shared `calls` array and returns itself, and whose `when(c, f)` calls `f(self)` when `c` (record nothing for `when`). Cases in Tests.
5. `dg-changes/RECIPE.md:59`: keep the sentence; append "`panel(t, { id, part })` draws every panel's root (Frame card or flat, Surface theme colour, Corners radius) and `surface(t)` gives the fill; copies also live in dg-tasks and dg-agents."

### T2 Style page
Decision 7. Docs: `dg-settings/README.md:41` adds "Frame (Card, Flat) and Surface (Background, Chrome, Surface, Raised: a colour of the current theme)" to the Style bullet; `dg-settings/RECIPE.md:27` adds Frame and Surface to the keys written to `data/style/settings.json`. Never name a method in V2's forbidden list.

### T3 Panel roots
Decisions 4-6. Docs: `dg-agents/RECIPE.md:11` "background `t.chrome`" → "drawn by look.js `panel(t, { part: "bottom" })` (the Style page's Surface and Frame; the bottom of the Spaces card)"; `dg-spaces/RECIPE.md:9` "on the chrome background (`t.chrome`)" → "inside look.js `panel(t, { part: "middle" })` (the middle of the Spaces card)"; `dg-nav/RECIPE.md:7` "A column on the `chrome` background" → "A column drawn by look.js `panel(t, { id: "rail" })` (Frame and Surface from the Style page)" and "44x40" → "full rail width x 40"; `dg-workspace-chrome/RECIPE.md:9` 'Both regions use the theme's `chrome` background' becomes 'The header draws the top part of the Spaces card and the footer the Surface colour of the Style page'. Write `t.chrome` in none of the four docs.

## Tests

- T1 `dg-changes/tests/look-style.test.js` (bun:test):
  - happy: `styleOf(undefined)` has `frame` `card`, `surface` `background`; `styleOf({ frame: "flat", surface: "raised" })` keeps both; with `style.settings` unset, `panel(t)` records `bg` with `t.background`, `border_l(1)`, `border_r(1)`, `border_t(1)`, `border_b(1)`, `rounded(10)`, `overflow_hidden`; `panel(t, { id: "x" })` records `id("x")` first; `surface(t)` returns `t.chrome` after `store["style.settings"] = { surface: "chrome" }`.
  - edge: `frame: "flat"` records `bg` and no `border_*`, `rounded*` or `overflow_hidden`; `part: "top"` records `rounded_t(10)`, `border_t`, no `border_b`; `part: "middle"` records `bg`, `overflow_hidden`, `border_l`, `border_r` and `border_color`, and records none of `border_t`, `border_b`, `border_1`, `rounded`, `rounded_t`, `rounded_b`; `"bottom"` records `rounded_b(10)`, `border_b`, no `border_t`; `corners: "round"` gives `rounded(15)`; unknown `frame`/`surface` values (`"x"`, `"toString"`, `3`) fall back to `card`/`background`. The existing cases still pass.
  - `look-copies.test.js`: nine identical copies; `panel` and `surface` exported.
- T2 `dg-settings/tests/style.test.mjs`: `cleanStyle({ frame: "flat", surface: "raised" })` keeps both; `cleanStyle({ frame: "box", surface: "#ff0000" })` → `{}`; `cleanStyle({ surface: "canvas" })` → `{}`. Existing suite passes.
- T3: n/a for new unit tests: render calls only; the suites of the nine mods and `herdr-app check` run in V3; the look in Manual M1-M5.

## Manual steps

Validated by build/tests only, NOT tested live. After the plan lands, on Windows copy or link the changed mods (dg-changes, dg-prs, dg-inbox, dg-skills, dg-tasks, dg-spaces, dg-agents, dg-workspace-chrome, dg-nav, dg-settings) into Herdr's mods folder the way you install them (on Linux `./install.sh`), then restart Herdr.
- M1: with no style chosen, Explorer, PRs, Inbox, Skills and Tasks look as before; the Spaces panel is one card (rounded top above the header, rounded bottom under Agents); the rail is a card.
- M2: Settings → Style → Frame Flat: every panel, the Spaces panel and the rail fill edge to edge with no line or corner; Card brings them back; in flat Frame the line between Spaces and Agents stays.
- M3: Surface Background, Chrome, Surface, Raised: every panel, the Spaces card and the rail take the same colour, the dots match; switch the theme (light and dark): the colour follows. Note any field or row that keeps another colour (Non-goals).
- M4: Corners Square, Soft, Round: card corners 0, 10, 15 px everywhere. The Spaces card shows no gap or line between header and list and no extra one above Agents (Decision 3); drag the list/agents boundary; change Density: the brand header still lines up with the other headers.
- M5: rail: selection bar, badges and the settings dot show fully inside the card line; icons centred. Restart Herdr: Frame and Surface are kept.

## Todo

- [x] T1 look.js Frame, Surface, `panel()`; copies and tests (V1)
- [x] T2 Style page rows (V2, V4)
- [x] T3 panel roots, Spaces parts, rail, docs (V3, V4)
- [ ] Manual M1-M5 (live)

## As built at close

- T3 extra: `dg-workspace-chrome/RECIPE.md` line 17 (footer) also reworded to "Surface background". dg-agents keeps its `border_t(1)` unconditionally (it is the only line in flat Frame; the bottom part draws none in card Frame).
- No escalations; V1-V4 pass (V4: 389 pass, 0 fail). Z-M1 (seam of the three-part Spaces card) is open until Manual M4.
- Manual M1-M5 not run: validated by build/tests only, NOT tested live.

## Baseline
```text
11c1c7ce7594fc5e23045d22f67dee63d967da7b
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-panel-style.md
?? docs/tasks/plan-workflow-canvas.md
```
