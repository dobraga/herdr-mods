# Rail

A 44 px icon column at the window's left edge (mod `dg-nav`, title `Rail`). Its side icons pick the panel of the side bar beside it, its page icons cover the main area with a page, and it is the only mod that knows those layout ids: other mods run `dg-nav.view:<id>` or `dg-nav.toggle-side` and read `shared("nav.view")`.

## What you see

A column on the `chrome` background, items centered, 8px bottom padding. Every icon cell is 44x40 with an 18px icon, muted, foreground on hover, and a tooltip.

- **Logo** (header-height row, 46px by default, follows the Style page's density): `image("frame/welcome/herdr.png")`, 22px, radius 5.
- **Side icons**, in order (tooltip `<Label> (Ctrl+Space <n>)`): Spaces `mods/workspace-chrome/layers.svg`, Files `mods/workspace-chrome/files.svg`, Changes `mods/dg-changes/changes.svg`, PRs `mods/dg-prs/pull-request.svg`, Tasks `mods/dg-tasks/tasks.svg`, Inbox `mods/dg-inbox/inbox.svg`.
- **Separator:** a 20x1 `border` line with 6px above and below.
- **Page icons:** Dashboard, Usage, Skills, from `mods/dg-nav/icons/<id>.svg` (24x24 viewBox, `stroke="currentColor"`, stroke 1.8, round caps and joins, copied from the mockup `docs/mockups/openbot-rail.html`).
- **Filler**, then **Settings** (`mods/workspace-chrome/settings.svg`, tooltip `Settings (Ctrl+,)`, a 7px `accent` dot at its top right when `updates().app.ready`) and **Add machine** (`mods/workspace-chrome/plus.svg`, tooltip `Add machine`).
- **Marks:**
  - The picked side icon: foreground color. With the side bar open and Terminals shown it also has a 2x20 `accent` bar (radius 1) on its left edge, 10px from the top; folded or under a page, the color only.
  - The shown page icon: foreground color and the bar.
- **Badges** (absolute, top right of the cell):
  - Inbox: a 14px red (`ansi1`) pill, radius 7, 9.5px semibold `background` text, with `needsYou + alerts` of `shared("inbox.count")` when above 0.
  - Usage: a 7px red dot when any `status.signals.usage[].level` is `critical`.

## How it behaves

State (`nav.js`) = `{side, page, collapsed, focus}`. `page` null is Terminals; `focus` is the `{space, tab}` seen when a page was shown.

- **The layout is the truth.** Before every change, the state is rebuilt from `layout()` with `stateFromLayout(tree, prev)`:
  - `side` from `sidebar-body.active`. The panel `changes` serves both Files and Changes, so the previous side breaks the tie: it stays `files` only when `files` was picked, else `changes`.
  - `collapsed` from `sidebar.hidden`.
  - `page` from `views.active` when it is a page id; `terminals` or an old view id (such as `changes`) is Terminals.
  A key, a CLI `layout.select`, `ctrl-shift-b` (`layout.toggle:sidebar`) or Herdr's restore therefore never leaves the rail toggling a stale pick.
- **Actions** (`reduce`):
  - `view:<side id>`: that side, side bar open, Terminals. Never folds.
  - `view:<page id>`: that page, with `focus` = `focused()`'s `{space, tab}`; the side bar is untouched.
  - `view:terminals`: Terminals; side bar untouched.
  - A click on a side icon: if it is the picked side and Terminals is shown, it folds or opens the side bar; else the same as `view:<id>`. A click on the shown page does nothing more.
  - `toggle-side`: folds or opens; the main area is untouched.
  - `focus-change`: Terminals, if a page is shown.
  - Unknown ids and commands are ignored.
- **Layout commands** (`layoutOps(prev, next, CAPS)`), only for what changed: `layout.select {stack: "sidebar-body", child: panelOf(side)}` (`files` → `changes`), `layout.hide` / `layout.show {id: "sidebar"}`, `layout.select {stack: "views", child: page ?? "terminals"}`. `CAPS` = `{show: "select", collapse: "hide"}`, the verdicts of `docs/research/rail-spike.md`. Herdr keeps the side bar's width while it is hidden, so the rail stores no width (`.state` omits it when it equals the file's 280).
- **Publishing:** after each change `shared("nav.view")` = `{id: page ?? "terminals", side, collapsed, at}`, set only when `id`, `side` or `collapsed` differ from the shared value (the time alone is no change; `render` never publishes).
- **Start:** `init` selects `views` → `terminals` when another child is picked (a page is never restored), then publishes the state read from `layout()`.
- **Timer:** one `cx.timer.every(500)`. It rebuilds the state from `layout()` and publishes it when it changed, so picks made outside the rail reach `nav.view`. While a page is shown it reads `focused()`: a page picked outside the rail gets its `focus` there; a `space` or `tab` different from `focus` (`focusChanged`, null on either side is no change) dispatches `focus-change`. With Terminals shown it never calls `focused()`.
- **Clicks:** every icon stops the left mouse-down (`.on_mouse_down("left", stop_propagation)`), because the `rail` block is a window drag area (`window_drag: true`), then acts in `on_click`.
- **Commands** (`nextCommand()`, with or without the `dg-nav.` prefix): `view:<id>` and `toggle-side`; anything else is ignored.

## Built from

Files in `mods/dg-nav/`:
- `mod.json`: `{ "place": "none", "title": "Rail" }`.
- `main.js`: the `Rail` view (default export): the icons, the command loop, the 500 ms timer.
- `nav.js`: pure: `ITEMS` (`{id, label, kind: "side"|"page", key, icon}` in rail order), `SIDE_IDS`, `PAGE_IDS`, `itemOf`, `CAPS`, `DEFAULT_WIDTH`, `panelOf`, `initialState`, `parseCommand`, `reduce`, `layoutOps`, `focusChanged`, `findNode`, `stateFromLayout`, `navView`, `sameView`, `tooltipOf`, `inboxBadge`, `usageCritical`.
- `icons/dashboard.svg`, `icons/usage.svg`, `icons/skills.svg`.

Tests (`bun test dg-nav/tests`): `nav.test.mjs` (the model: actions, layout commands, the Files/Changes tie, focus, badges, tooltips) and `layout.test.mjs` (reads `setup/main-folders.json` and `setup/keys.json`: root `rail`, `sidebar`, `work`; the rail 44 px pinned, `dg-nav`, `window_drag`; `sidebar` 280 px, min 220, max 480, resizable; `sidebar-body` children and mods; `brand` on `dg-workspace-chrome`; `views` children `terminals`, `dashboard`, `usage`, `skills`; one `dg-changes`; no `nav`, `side`, `panel`, `sidebar-footer`; the `ctrl-space` keys; the gallery copies). They read the layout as JSON, so they pass without the named mods installed.

Imports: `gpui-kit` (`View`, `div`, `image`, `svg`), `gpui-base` (`v_flex`), `herdr` (`theme`, `run`, `layout`, `shared`, `setShared`, `nextCommand`, `checking`, `focused`, `updates`). `init` skips the layout reads, the command loop and the timer when `checking()`.

Herdr commands via `run`: `layout.select {stack: "sidebar-body" | "views", child}`, `layout.hide {id: "sidebar"}`, `layout.show {id: "sidebar"}`, `mod.open {name: "dg-settings" | "machine-add"}`.

`shared()` keys:
- Written: `nav.view` = `{id, side, collapsed, at}`.
- Read: `inbox.count` (`{needsYou, alerts}`, from dg-inbox), `status.signals` (`usage: [{level}]`, from dg-status-bar; absent until it publishes it).

## Watch out

- **Runs programs**: none. **Network**: none. **Files**: none.
- **Layout ids are its contract**: `rail`, `sidebar`, `sidebar-body` (children `spaces`, `changes`, `prs`, `tasks`, `inbox`) and `views` (children `terminals`, `dashboard`, `usage`, `skills`). Renaming one in the layout breaks the matching command silently.
- The `spaces` panel of `sidebar-body` holds the `dg-spaces` block, also with id `spaces` (the tree the spike proved). `layout.select` names the stack, so it is not ambiguous; a `layout.hide {id: "spaces"}` would be.
- After a restart the rail can't tell Files from Changes (both are the `changes` panel): it comes back as Changes.
- Hidden panels and pages keep running their timers (Herdr does not pause a hidden stack child). A page's mod that polls should check `shared("nav.view")?.id`, and a side panel's `side` and `collapsed`, and skip work while not shown.
- Depends on sibling mods only for content: the panels' and pages' mods, `inbox.count` from `dg-inbox`, `status.signals` from `dg-status-bar`, and icons from their folders.
- No keys.json entry is required; the author's binds `ctrl-space 1` to `ctrl-space 9` to `dg-nav.view:<id>` in rail order and `ctrl-space 0` to `dg-nav.toggle-side`.
