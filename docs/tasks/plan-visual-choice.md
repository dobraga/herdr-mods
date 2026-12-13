# Plan: the Look choice (Workbench or Herdr) also sets list rows and tiles, Chat list included

Status: draft, waiting for approval (2026-12-13).

## Goal

Settings > Style > Look already switches every layout between Workbench (cards, tile headers) and Herdr (flat, plain headers, compact). After this plan, list rows and icon tiles drawn by the shared helpers follow it too, and so does the Chat list: Workbench = card rows and tinted tiles, Herdr = flat compact rows and outlined tiles. Panels with their own rows (Agents, Tasks list, Files and Git trees, tab bar, status bar) keep one row look; their header and empty-state tiles follow the Header setting.

## Approach

The Look presets set Frame and Header, but the shared row and tile helpers ignore both, and the Chat list draws its own rows. Make the row helper follow Frame and the tile helper follow Header, and make the Chat list use both helpers.

- No new setting: Look, Frame and Header already exist in every layout. Alternative, a new "Visual" key: a second switch that means the same as Look.
- Change the shared row and tile helpers only. Alternative, restyle every mod's own drawing code: many files and no single switch.
- The tab bar needs no change: it has one look in every layout today.
- The Chat layout's centre header is in no layout today, so it is left as is (Open question).

## Steps

- T1 Rows follow Frame, tiles follow Header, Chat list uses both, docs

## Tests

- V1 The row helper draws a card or a flat row, the tile helper a tint or an outline; every copy is identical.
- V2 The Chat list draws through the shared row and tile helpers; its mod check passes.
- V3 Every touched mod's tests and mod checks still pass; the Settings docs say Look also sets rows.
- Manual: Look > Herdr: Spaces, Inbox, PRs, Skills, Ports, Settings and the Chat list show flat rows and outlined tiles.
- Manual: Look > Workbench: the same panels and the Chat list show cards and tinted tiles.
- Manual: restart Herdr: the choice is kept.

## Risks

- Panels that draw their own rows keep one row look in both presets.
- With Herdr, cards that grouped things (Spaces folders, Settings groups) lose their outline; the shown space keeps only its fill.
- Anyone who set Frame to Flat or Header to Title only by hand, outside the presets, now also gets flat rows or outlined tiles.

## Open questions

- The centre agent header (56 px strip) is in no layout today; should it come back in every layout? It is a layout change, not a style. Default: no.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; look.js = the shared UI helpers, source `dg-changes/mods/dg-changes/look.js`, byte copies in 12 other mods; `style.settings` = the shared Herdr value holding the Style page's choices, written by dg-settings to `data/style/settings.json`, seeded by dg-nav at start, read by look.js `style()`; `styleOf(raw)` = the look.js parser of `style.settings` (keys corners, density, header, frame, surface); Frame = the Style row whose values are `card` and `flat`; Header = the Style row whose values are `tile` and `plain`; Look = the Style row that writes a preset of the five keys (`THEMES` in `dg-settings/mods/dg-settings/style.js`: workbench = frame card, header tile; herdr = frame flat, header plain, density compact, surface chrome); `tile()` / `cardRow()` = the look.js icon-tile and list-row helpers; `segmented(t, id, options, value, pick)` = the look.js segmented-choice helper (`look.js:104`); Chat list = dg-herd's `role: "list"` panel (`dg-herd/mods/dg-herd/list.js`); letter tile = the 28 px tile with a space's initials (`letterTile` in `dg-herd/mods/dg-herd/model.js`); Chat layout = `dg-workbench-layout/layouts/dg-workbench-layout-chat.json`; right-panel layout = `dg-workbench-layout/layouts/dg-workbench-layout.json`; `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; plan stems = any file `docs/tasks/<stem>.md` (open) or `docs/tasks/archive/*<stem>.md` (closed); the stems named in Prerequisites are all open plans in `docs/tasks/`.

## Scope

Repo `C:\Users\dougl\src\herdr-mods`, branch `feat/rail-layout` (the current branch; no new branch, commit only when the person asks). Changed ranges at `7e21ca1`:

- `dg-changes/mods/dg-changes/look.js:70-75` (`tile`), `:197-203` (`cardRow`); behaviour change: yes.
- The 12 copies `<mod>/mods/<mod>/look.js` for dg-agents, dg-dashboard, dg-herd, dg-inbox, dg-nav, dg-ports, dg-prs, dg-settings, dg-skills, dg-spaces, dg-tasks, dg-workspace-chrome: replaced whole by `cp` of the source; behaviour change: yes (same as the source).
- `dg-changes/tests/look-style.test.js:4` and `:12` (the `div` and `h_flex` mocks become `(...a) => chain(...a)`), `:15` (import gains `cardRow`, `tile`) and new cases at the end; behaviour change: no.
- `dg-changes/RECIPE.md:60` (one sentence); behaviour change: no.
- `dg-herd/mods/dg-herd/list.js:10` (import gains `tile`, `cardRow`), `:178-222` (project rows and closed-folder rows); behaviour change: yes.
- `dg-herd/RECIPE.md:9-15` (rows paragraph, rewritten to the drawn rows), `dg-herd/README.md:8-14` (one bullet added); behaviour change: no.
- `dg-settings/README.md:13`, `:51`, `dg-settings/RECIPE.md:29` (Look also sets rows and tiles); behaviour change: no.
- Not touched: `dg-settings/mods/dg-settings/style.js` (`STYLE_KEYS`, `cleanStyle`, `THEMES`), `dg-settings/mods/dg-settings/main.js`, `dg-settings/tests/style.test.mjs`, `styleOf` and the stored format, dg-tabs (one drawing path for every layout: `dg-tabs/mods/dg-tabs/main.js:242`, `:321`), `dg-herd/mods/dg-herd/header.js`, every layout JSON, dg-nav's seeding (`dg-nav/mods/dg-nav/main.js:62-67`), mods that draw their own rows.

Prerequisites: HEAD `7e21ca1` (`git rev-parse --short HEAD`, 2026-12-13). `git status --short` lists only untracked plan files (`plan-visual-choice.md`, `plan-layout-placement.md`) (2026-12-13): every owned path is clean. All 13 look.js files equal the source (`cmp`, 2026-12-12). Tools: `bun`, `rg`, `herdr-app`, `cmp` (`which`, 2026-12-12). Baseline (2026-12-12): `bun test dg-changes/tests/look-copies.test.js dg-changes/tests/look-style.test.js dg-settings/tests dg-spaces/tests/look-copy.test.mjs dg-ports/tests/look-copy.test.mjs dg-herd/tests` 93 pass, 0 fail; `bun test` of dg-settings, dg-spaces, dg-herd, dg-ports, dg-inbox, dg-prs, dg-skills, dg-nav, dg-agents, dg-tasks, dg-dashboard tests: 0 fail each; `bun test dg-changes/tests` has 2 failures already at HEAD (timeouts in history and search integration tests), so V3 runs only dg-changes' look tests; `herdr-app check` passes for all 13 look.js mods. Open plans naming owned paths: plan-rail-layout (draft, already landed in `7e21ca1`) owns `dg-herd/mods/dg-herd/list.js`, the dg-herd docs and `look-copies.test.js`, and pins only test runs; plan-rail-git-tabs (draft) owns every look.js copy for the `segmented` badge, already present (`look.js:116`); plan-spaces-picker (draft, Gate) owns the look.js copies for `segmented` `dot` and `menu`, already present (`look.js:117-118`); none of their pins is changed here. Other plans that name owned paths, all pins kept (this plan only adds text to the docs and keeps every pinned look.js line): plan-panel-style and plan-rail-style pin look.js `export function panel(t, { id, part = "whole" } = {})`, `export const surface = (t) =>`, `"raised"`, `rounded_t(`, `rounded_b(`, `shared("style.settings")`, `export function styleOf`, `export const style`, `o.menu(cx)`, `bg(o.dot)`, `Spaces (dg-spaces)` and forbid hex literals, `.rounded(<digit>` and `.h(46|28|24|22)` (the new text has none); plan-rail-style also pins dg-changes RECIPE `dg-prs, dg-settings and dg-spaces, checked` and `style.settings`; plan-dashboard-v2 pins `import { panel } from "./look.js";` in dg-tasks main.js; plan-live-ports pins `from "./look.js"` in dg-ports main.js; plan-git-panel-layout (draft, approved) pins dg-changes main.js and git-layout.js strings only; plan-exec-limit (draft) pins dg-changes RECIPE `exec-limit`; plan-powertools-learnings and plan-visual-polish-explorer-skills-inbox pin dg-changes RECIPE `Files | Changes | History | Search` and `look.js`; plan-fork-upstream-sync (draft), plan-gallery-marketing, plan-perf-resources and plan-quick-open-files-tab name dg-changes RECIPE but pin other files; plan-machine-chips, plan-project-search, plan-rail-layout-defaults and plan-session-hibernate pin other dg-settings strings (machine switcher, search rows, `NAV_ITEMS`, `cleanNavHidden`, Sessions); plan-machine-follow and plan-settings-rework pin dg-settings RECIPE `machine-io`, `app.settings`, `look.js`, `Spaces` and README `Native settings`; plan-theme-choice pins dg-settings README `Look (Workbench or Herdr` and RECIPE `THEMES`, `` `themeOf` `` (all kept: the doc edits add text after them).

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 look.js `cardRow` follows Frame and `tile` follows Header, copied to the 12 copies; Chat list rows through `cardRow` and `tile`; tests and docs | medium | mid | Modify `dg-changes/mods/dg-changes/look.js`; Modify `dg-agents/mods/dg-agents/look.js`; Modify `dg-dashboard/mods/dg-dashboard/look.js`; Modify `dg-herd/mods/dg-herd/look.js`; Modify `dg-inbox/mods/dg-inbox/look.js`; Modify `dg-nav/mods/dg-nav/look.js`; Modify `dg-ports/mods/dg-ports/look.js`; Modify `dg-prs/mods/dg-prs/look.js`; Modify `dg-settings/mods/dg-settings/look.js`; Modify `dg-skills/mods/dg-skills/look.js`; Modify `dg-spaces/mods/dg-spaces/look.js`; Modify `dg-tasks/mods/dg-tasks/look.js`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`; Modify `dg-changes/tests/look-style.test.js`; Modify `dg-changes/RECIPE.md`; Modify `dg-herd/mods/dg-herd/list.js`; Modify `dg-herd/README.md`; Modify `dg-herd/RECIPE.md`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V1, V2, V3 |
| T2 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-visual-choice.md` | T1 | 2 | `python3 -I C:/Users/dougl/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-visual-choice.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-changes/tests/look-style.test.js dg-changes/tests/look-copies.test.js dg-settings/tests/look-copy.test.mjs dg-spaces/tests/look-copy.test.mjs dg-ports/tests/look-copy.test.mjs && for m in dg-agents dg-dashboard dg-herd dg-inbox dg-nav dg-ports dg-prs dg-settings dg-skills dg-spaces dg-tasks dg-workspace-chrome; do cmp -s $m/mods/$m/look.js dg-changes/mods/dg-changes/look.js || exit 1; done && F=dg-changes/mods/dg-changes/look.js && rg -qF 'if (s.frame === "flat") return' $F && rg -qF '.when(s.header === "plain", (el) => el.bg(t.raised).border_1().border_color(t.border))' $F && ! rg -q '"#[0-9a-fA-F]{3,8}"' $F && ! rg -q '\.rounded\([0-9]' $F && ! rg -qF 'visual' $F && T=dg-changes/tests/look-style.test.js && rg -qF 'test("cardRow: frame card draws a card, flat a flat row"' $T && rg -qF 'test("tile: header tile tints, plain outlines"' $T && rg -qF 'flat full-width row' dg-changes/RECIPE.md
V2: herdr-app check dg-herd/mods/dg-herd 2>&1 | grep -q 'check passed' && L=dg-herd/mods/dg-herd/list.js && rg -q 'import \{[^}]*\bcardRow\b[^}]*\} from "\./look\.js"' $L && rg -q 'import \{[^}]*\btile\b[^}]*\} from "\./look\.js"' $L && rg -qF 'cardRow(t, `herd-row-${id}`, { hover: !on })' $L && rg -qF 'cardRow(t, `herd-folder-${f.id}`)' $L && ! rg -qF 'h_flex().id(`herd-row-' $L && rg -qF 'Settings > Style > Look' dg-herd/README.md && rg -qF 'cardRow' dg-herd/RECIPE.md
V3: bun test dg-changes/tests/look-style.test.js dg-changes/tests/look-copies.test.js dg-settings/tests dg-spaces/tests dg-herd/tests dg-ports/tests dg-inbox/tests dg-prs/tests dg-skills/tests dg-nav/tests dg-agents/tests dg-tasks/tests dg-dashboard/tests && for m in dg-changes dg-agents dg-dashboard dg-herd dg-inbox dg-nav dg-ports dg-prs dg-settings dg-skills dg-spaces dg-tasks dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done && git diff --quiet 7e21ca1 -- dg-settings/mods/dg-settings/style.js dg-settings/mods/dg-settings/main.js dg-settings/tests/style.test.mjs && rg -qF 'flat rows' dg-settings/README.md && rg -qF '`cardRow`' dg-settings/RECIPE.md
```

## Decisions

1. **No new key; the existing Frame and Header drive rows and tiles.** The Look presets already set `frame` and `header` for every layout (`THEMES`, `dg-settings/mods/dg-settings/style.js:37-40`: workbench card/tile, herdr flat/plain), and look.js already parses both (`look.js:30-31`). Only `cardRow` (`look.js:198-203`) and `tile` (`look.js:71-75`) ignore them. Rejected: a new `visual` key with its own Style row (first draft): it duplicates Look, adds a `STYLE_KEYS`/`cleanStyle` schema change, and breaks the verbatim `STYLE_KEYS` pin of plan-theme-choice.
2. **Mapping.** `cardRow` follows Frame: `card` = today's card, `flat` = the Chat list's flat row. `tile` follows Header: `tile` = today's tint, `plain` = the Chat list's outlined tile (raised fill, 1 px border). Reason for each pairing: Frame already means "card vs edge-to-edge" for panels (`look.js:42-55`), and Header `plain` already means "no tinted header tile" (`look.js:77-82`), so the outlined tile only shows where Header is plain (row tiles, `emptyState`, dg-settings and dg-spaces tiles). Evidence of the two looks: the Chat list's flat rows (`list.js:196-197`: `gap(9).px(12).py(5)`, hover background, selected fill) and outlined letter tiles (`list.js:184-185`: `bg(t.raised).border_1()`); the right-panel mods' `cardRow` users `dg-spaces/mods/dg-spaces/main.js:857`, dg-inbox `:636-664`, dg-prs `:167`, dg-skills `:456`, `:540`, `:639`, dg-ports `:214`, dg-settings `:767`. Panel header and frame are already look.js `header`/`panel` in both layouts (`list.js:156`, `:169`).
3. **The tab bar is not part of the choice.** dg-tabs has one drawing path for every layout (`dg-tabs/mods/dg-tabs/main.js:242`, `:304`, `:321`); the layouts differ only in props (`newMenu`, `window`), which change behaviour, not the look.
4. **The centre header is not part of the choice.** No layout places a `role: "header"` dg-herd block: the Chat layout's `work` column is tabs, views, status row (`dg-workbench-layout-chat.json:89-185`, asserted by `dg-nav/tests/layout-chat.test.mjs:57`). A style key cannot add a block to a layout. Docs that still describe it (`dg-herd/README.md:13`, `:18`, `README.md:146`) are out of scope (Open question).
5. **look.js text** (source copy; then `cp` it over the 12 copies). `tile` (replace `:70-75`):
   ```js
   /** A rounded square, the icon (or a short text) centred in `color`. Header 26/14, row 28/14, empty state 36/18.
    *  Header style "tile": filled with a tint of `color`; "plain": the raised colour and a 1 px border (the Chat list's letter tiles). */
   export function tile(t, icon, color = t.accent, size = 28, iconSize = 14) {
     const s = style();
     return div().size(size).flex_none().flex().items_center().justify_center().rounded(s.r(size >= 36 ? 10 : 8))
       .when(s.header === "plain", (el) => el.bg(t.raised).border_1().border_color(t.border))
       .when(s.header !== "plain", (el) => el.bg(tint(color, "1f")))
       .child(glyph(icon, iconSize, color));
   }
   ```
   `cardRow` (replace `:197-203`):
   ```js
   /** A list row. Frame "card": a card, 9 px radius by default, 1 px border, surface background (`hover`: the border darkens).
    *  "flat": a flat full-width row, 12 by 5 px padding, no border (`hover`: the hover background), like the Chat list.
    *  A row (items centred) by default, `col` for a column. */
   export function cardRow(t, id, { col = false, hover = true } = {}) {
     const s = style();
     if (s.frame === "flat") return (col ? v_flex().id(id).gap(6) : h_flex().id(id).gap(9).items_center())
       .flex_none().w_full().px(12).py(5)
       .when(hover, (el) => el.hover((h) => h.bg(t.hover)));
     return (col ? v_flex().id(id).gap(6) : h_flex().id(id).gap(10).items_center())
       .flex_none().mx(8).my(3).px(10).py(8).rounded(s.r(9)).border_1().border_color(t.border).bg(t.surface ?? t.raised)
       .when(hover, (el) => el.hover((h) => h.border_color(t.input)));
   }
   ```
   The card branch draws exactly today's card. The flat branch sets `w_full` and no margin, so callers that chain `.mx(0)` (dg-settings `:767`, dg-spaces `:857`) still work. The header comment (`look.js:8-9`) already says every helper reads frame and header through `style()`; it stays.
6. **Chat list through the helpers** (`list.js`). Import line `:10` becomes `import { WC, header, button, emptyState, panel, style, tile, cardRow } from "./look.js";`. Project rows (`:183-188` and `:196-197`; the local `tile` is renamed `avatar`, the `plus`, `on_hover`, `on_click` and children stay as today):
   ```js
   const ring = on ? t.selected : s.frame === "flat" ? bg : t.surface ?? t.raised; // the row's own fill (`s` = `style()`, `bg` = the panel fill, both already in scope in `list.js`)
   const avatar = tile(t, lt.letters, t[`ansi${lt.slot + 1}`] ?? t.foreground, 28, 11).relative().font_semibold()
     .when(Boolean(r.lead?.status), (el) => el.child(div().absolute().right(-2).bottom(-2).size(9).rounded_full()
       .bg(stateColor(t, r.lead.status)).border(2).border_color(ring)));
   // ...
   return cardRow(t, `herd-row-${id}`, { hover: !on }).cursor_pointer()
     .when(on, (el) => el.bg(t.selected).border_color(t.accent))
     .on_hover(/* as today */)
   ```
   Copy the rest of the chain verbatim from `list.js:196-211`, renaming the local `tile` to `avatar` (`.child(avatar)`, `list.js:204`) and using `cardRow(...)` for the hand-built row.
   Closed-folder rows (`:216-221`):
   ```js
   return cardRow(t, `herd-folder-${f.id}`).cursor_pointer().opacity(0.6)
     .on_click((_e, cx) => { cx.stop_propagation(); this.openFolder(f, machine, cx); })
     .child(tile(t, lt.letters, t[`ansi${lt.slot + 1}`] ?? t.foreground, 28, 11).font_semibold())
     .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(f.name));
   ```
   Under the Herdr preset (frame flat, header plain) this draws today's rows (`glyph` draws a non-svg text at `iconSize + 1` = 12 px, `look.js:64-65`; same radius `s.r(8)`, fill, border, padding, hover). `agentTile` (the 20 px tab tiles) stays.
7. **No Settings code.** The Look, Frame and Header rows and `segmented(t, id, options, value, pick)` (`look.js:104`) already exist; only the dg-settings README and RECIPE say that Look (and Frame, Header) now also set list rows and tiles.

## Alternatives considered

- A new stored `visual` key and Style row (first draft of this plan): duplicates Look and changes the settings schema (Decision 1).
- Restyle each mod's own row code (dg-agents, dg-tasks, dg-changes trees) under the presets: dozens of drawing sites and no single place to keep them equal; the shared helpers already reach six mods through `cardRow` (Decision 2) and more through `tile`, `header` and `emptyState`.
- A layout-level switch (separate layout files per look): layouts cannot set how a mod draws its rows, and it would double the three layout files.
- Drive `tile` by Frame too (one key for both): Header plain already removes the tinted header tile, so outlined tiles belong with it; a flat frame with tinted tiles stays possible.

## Non-goals

The centre header block, layout JSON, dg-tabs, dg-settings code, mods with their own rows, and the stale header text in dg-herd README and the root README.

## Risks

- Mods that draw their own rows keep one row look (Plan Risks); their `header` and `emptyState` tiles follow Header.
- Under Frame flat, grouping cards lose their outline: dg-spaces folder cards (`dg-spaces/mods/dg-spaces/main.js:857`, the shown space's stronger border becomes invisible, its fill stays), dg-settings groups (`main.js:767`), dg-prs active-branch card (accent border invisible, `selected` fill stays). Checked at Manual M1.
- Multi-line rows (dg-prs `col` rows, dg-skills, dg-inbox) lose their card separator under Frame flat; M1 checks them.
- Side effect: anyone who set Frame flat or Header plain by hand, outside the presets, also gets flat rows or outlined tiles (Plan Risks). Accepted: those rows already mean "flat" and "no tinted tile".
- `.font_semibold()` is set on the tile element; its letters being bold relies on gpui text-style inheritance to the text child [UNVERIFIED]; checked at Manual M2 (letters bold).
- Chained `.bg()` / `.border_color()` after `cardRow` must win over the helper's: the existing pattern already relies on it (`dg-settings/mods/dg-settings/main.js:767` overrides `mx`, plan-settings-rework).

## Rollback

Revert the T1 commit. No stored key or format changes, so nothing to migrate.

## Context

- look.js: `dg-changes/mods/dg-changes/look.js:1-10` (header comment), `:15-34` (constants, `styleOf`), `:37` (`style()`), `:42-55` (`panel`, Frame), `:64-75` (`glyph`, `tile`), `:77-87` (`header` uses `tile`, Header plain), `:104` (`segmented`), `:169-175` (`emptyState` uses `tile`), `:197-203` (`cardRow`).
- Chat list: `dg-herd/mods/dg-herd/list.js:10` (imports), `:39-48` (`agentTile`), `:153-224` (`render`).
- Settings: `dg-settings/mods/dg-settings/main.js:1144-1151` (Look, Corners, Density, Header, Frame, Surface rows); `dg-settings/mods/dg-settings/style.js:37-40` (`THEMES`).
- Tests: `dg-changes/tests/look-style.test.js:4` (`gpui-kit` mock, defined before `chain`), `:6-11` (`chain`), `:12` (`gpui-base` mock), `:15` (import), `dg-changes/tests/look-copies.test.js:8`.
- Layouts: `dg-workbench-layout/layouts/dg-workbench-layout-chat.json:89-105` (work column, tabs block, no header), `dg-workbench-layout/layouts/dg-workbench-layout.json` (right panel: dg-workspace-chrome, dg-spaces, dg-agents, panel stack).
- dg-nav seeding: `dg-nav/mods/dg-nav/main.js:62-67`.
- Explorers: 4 started (cheap tier, low); all replied (open plans, dg-tabs drawing, Style page, look.js imports). Consultants: none; the planner runs on the strong tier, which consults nobody. Decision facts re-read directly (look.js, list.js, header.js, settings `:1040-1180`, style.js, layout JSONs, layout-chat test). Revised 2026-12-13 to the person's chosen direction (no new key; rows and tiles follow the Look presets).

## Task detail

### T1

1. Edit the source `dg-changes/mods/dg-changes/look.js` as Decision 5. Then `for m in dg-agents dg-dashboard dg-herd dg-inbox dg-nav dg-ports dg-prs dg-settings dg-skills dg-spaces dg-tasks dg-workspace-chrome; do cp dg-changes/mods/dg-changes/look.js $m/mods/$m/look.js; done`.
2. `dg-changes/tests/look-style.test.js`: change the mock factories to `div: (...a) => chain(...a)` (`:4`; the lazy arrow is needed because `chain` is defined after this line) and `h_flex: (...a) => chain(...a)` (`:12`); extend the import at `:15` to `{ styleOf, style, panel, surface, cardRow, tile }`; append the two tests named in V1 (cases below).
3. `dg-changes/RECIPE.md:60`: add one sentence: `cardRow` follows Frame (a card, or a flat full-width row under Flat) and `tile` follows Header (a tint, or the raised colour with a border under Title only), so the Look presets restyle rows and tiles too.
4. `dg-herd/mods/dg-herd/list.js` as Decision 6. `dg-herd/RECIPE.md:9-15`: rewrite the rows paragraph to what the code draws: `cardRow` rows (a card under Frame card, a flat 12 by 5 px row under Flat; selected on `t.selected` with an accent border), a 28 px letter `tile` (tinted, or outlined under Header plain) with a 9 px state dot, the name and age, a row of 20 px agent tiles, the hover `+`; closed folders as `cardRow` at 60 % opacity. `dg-herd/README.md`: add a bullet after `:13`: "**Follows the Look choice.** Settings > Style > Look draws the rows as cards with tinted tiles (Workbench) or flat rows with outlined tiles (Herdr), like every other panel."
5. `dg-settings/README.md:13`: say the Look presets also restyle list rows and tiles (keep the text `Look`). `:51`: after the Look parenthesis, add "; Frame also makes list rows cards or flat rows, and Header tinted or outlined tiles". `dg-settings/RECIPE.md:29`: add that look.js `cardRow` follows `frame` and `tile` follows `header`, so the Look row restyles rows and tiles with no key of its own. No code change in dg-settings.
6. Run V1 to V3.

## Tests

- T1, look-style (bun, mocks as step 2; set `store["style.settings"]` per case and delete it after):
  - `cardRow: frame card draws a card, flat a flat row`: no store: the recorded calls include `["mx", 8]` and `["border_1"]`; with `{ frame: "flat" }`: they include `["w_full"]`, `["px", 12]`, `["py", 5]` and no `border_1` and no `mx` (edge case: `{ col: true, hover: false }` under flat records no `hover`).
  - `tile: header tile tints, plain outlines`: `tile(t, "AB", "#112233")` (a text icon: the `svg` mock returns null): no store records `["bg", "#1122331f"]` and no `border_1`; `{ header: "plain" }` records `["bg", t.raised]` and `["border_1"]` (edge case: `{ frame: "flat" }` alone keeps the tint).
- T1, dg-herd: no render test exists (list.js imports `herdr`); `herdr-app check` (V2) and Manual M2, M3.
- T1, dg-settings: n/a: no code change; V3 asserts its code and tests are untouched.

## Manual steps

- M1: Settings > Style > Look > Herdr in the right-panel layout: Spaces, Inbox, PRs, Skills, the Ports card and the Settings groups show flat rows and outlined tiles. Note any group that now reads poorly without its outline.
- M2: Look > Herdr in the Chat layout: the Chat list looks as before this change (flat rows, outlined letter tiles with bold letters, state dot ringed in the panel colour).
- M3: Look > Workbench in the Chat layout: the Chat list shows cards with tinted letter tiles; the active project's card has the selected fill and an accent border; the dot ring matches the card.
- M4: restart Herdr: the choice is kept (dg-nav seeds `style.settings` from the file).

## Todo

- [ ] T1 cardRow follows Frame, tile follows Header, copies, Chat list rows, tests, docs (V1, V2, V3)
- [ ] Manual M1 to M4 (live)

## As built at close

## Baseline
```text
7e21ca121b28f485f9671780cff6d78e57f0ef44
?? docs/tasks/plan-layout-placement.md
?? docs/tasks/plan-visual-choice.md
```

## As built
T1 ran on sonnet/medium, no escalation. Deviation: dg-herd README bullet placed at line 10 (plan line number was stale). Planner: opus/high, explorers 4, follow-ups 0, consult 0, plan-review 0/7/5 (rounds 1-2 on the first design; the Look-presets redesign got lint only).
