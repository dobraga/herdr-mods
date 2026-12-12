# Rail

A 44 px icon column at the window's left edge (mod `dg-nav`, title `Rail`). Its side icons pick the panel of the side bar beside it, its page icons open a page under the tab bar (with a page tab dg-tabs draws from `nav.view.pages`), and it is the only mod that knows those layout ids: other mods run `dg-nav.view:<id>`, `dg-nav.close-page:<page>`, `dg-nav.close` or `dg-nav.toggle-side` and read `shared("nav.view")`.

## What you see

A column drawn by look.js `panel(t, { id: "rail" })` (Frame and Surface from the Style page), items centered, 8px bottom padding. Every icon cell is full rail width x 40 with an 18px icon, muted, foreground on hover, and a tooltip.

- **Logo** (header-height row, 46px by default, follows the Style page's density): `image("frame/welcome/herdr.png")`, 22px, radius 5.
- **Side icons**, in order (tooltip `<Label> (Ctrl+Space <n>)`, so Git shows `Git (Ctrl+Space 3)`): Spaces `mods/workspace-chrome/layers.svg`, Files `mods/workspace-chrome/files.svg`, Git `mods/dg-prs/pull-request.svg` (it groups the side ids `changes` and `prs`), Tasks `mods/dg-tasks/tasks.svg`, Inbox `mods/dg-inbox/inbox.svg`.
- **Separator:** a 20x1 `border` line with 6px above and below.
- **Page icons:** Dashboard (`Ctrl+Space 6`), Usage (7), Skills (8), from `mods/dg-nav/icons/<id>.svg` (24x24 viewBox, `stroke="currentColor"`, stroke 1.8, round caps and joins, copied from the mockup `docs/mockups/openbot-rail.html`).
- **Filler**, then **Settings** (`mods/workspace-chrome/settings.svg`, tooltip `Settings (Ctrl+,)`, a 7px `accent` dot at its top right when `updates().app.ready`) and **Add machine** (`mods/workspace-chrome/plus.svg`, tooltip `Add machine`).
- **Marks:**
  - The picked side icon (`groupOf(side)`: Git for `changes` and `prs`): foreground color. With the side bar open and Terminals shown it also has a 2x20 `accent` bar (radius 1) on its left edge, 10px from the top; folded or under a page, the color only.
  - The shown page icon: foreground color and the bar.
- **Badges** (absolute, top right of the cell). The pill is 14px high (`min_w(14).h(14).px(3)`), red (`ansi1`), corner `style().r(7)` (follows the Style page corners), 9.5px semibold `background` text, drawn when its count is above 0:
  - Spaces: `spacesBadge(shared("agents.attention"), state)` = `agents.attention.count`, 0 while `side` is `spaces`, the side bar is open and Terminals is shown.
  - Git: none (the open-PR count `prs.count.total` is the red pill on the PRs chip).
  - Inbox: `inboxBadge(shared("inbox.count"))` = `needsYou + alerts`.
  - Usage: a 7px red dot when any `status.signals.usage[].level` is `critical`.

## How it behaves

State (`nav.js`) = `{side, git, page, pages, collapsed, focus}`. `side` is a side id (`spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`); `git` the last Git side id (`changes` or `prs`, default `changes`); `pages` the open page ids in open order; `page` the shown one, null for Terminals; `focus` the `{space, tab}` seen when the shown page was opened or re-shown, null with Terminals.

- **The layout is the truth.** Before every change, the state is rebuilt from `layout()` with `stateFromLayout(tree, prev)`:
  - `side` from `sidebar-body.active`. The panel `changes` serves both Files and Changes, so the previous side breaks the tie: it stays `files` only when `files` was picked, else `changes`.
  - `git` = `side` when it is `changes` or `prs`, else the previous `git`.
  - `collapsed` from `sidebar.hidden`.
  - `page` from `views.active` when it is a page id; `terminals` or an old view id (such as `changes`) is Terminals.
  - `pages` from the previous state; a page picked outside the rail that is not listed is appended.
  A key, a CLI `layout.select`, `ctrl-shift-b` (`layout.toggle:sidebar`) or Herdr's restore therefore never leaves the rail toggling a stale pick.
- **Actions** (`reduce`):
  - `view:<side id>`: that side, side bar open, Terminals; `changes` and `prs` also set `git`. Never folds. Open pages stay in `pages`.
  - `view:git`: the same as `view:<git>`.
  - `view:<page id>`: appends the page to `pages` when missing and shows it, with `focus` = `focused()`'s `{space, tab}`; an open page that is not shown is shown again and re-captures `focus`; the shown page changes nothing. The side bar is untouched.
  - `view:terminals`: Terminals; side bar and `pages` untouched. Idempotent: with Terminals shown it returns the same state and no layout command (dg-tabs and the focus watch can both fire it).
  - `close-page:<page>`: removes the page from `pages`. If it was shown, the page on its left is shown (`focus` kept), else the one on its right, else Terminals (`page` and `focus` null). The Herdr active tab never changes. A page that is not open changes nothing.
  - `close` (in `main.js`): `close-page:<shown page>` when a page is shown, else `run("tab.close", {id, confirmed: true})` with the active tab of the active space from `spaces()`; nothing when there is none.
  - A click on a side icon: if it is the current one (`groupOf(side)` for Git) and Terminals is shown, it folds or opens the side bar; else the same as `view:<id>`. A click on a page icon is `view:<page>`; on the shown page it does nothing more.
  - `toggle-side`: folds or opens; the main area is untouched.
  - `focus-change`: Terminals, if a page is shown; `pages` stay.
  - Unknown ids and commands are ignored.
- **Layout commands** (`layoutOps(prev, next, CAPS)`), only for what changed: `layout.select {stack: "sidebar-body", child: panelOf(side)}` (`files` → `changes`), `layout.hide` / `layout.show {id: "sidebar"}`, `layout.select {stack: "views", child: page ?? "terminals"}`. `CAPS` = `{show: "select", collapse: "hide"}`, the verdicts of `docs/research/rail-spike.md`. Herdr keeps the side bar's width while it is hidden, so the rail stores no width (`.state` omits it when it equals the file's 280).
- **Publishing:** after each change `shared("nav.view")` = `{id: page ?? "terminals", side, collapsed, pages: [{id, label, icon}], at}` (`pages` in open order, from `ITEMS`), set only when `id`, `side`, `collapsed` or the page ids differ from the shared value (the time alone is no change; `render` never publishes).
- **rail.state:** `localStorage` key, JSON `{side, git}`, written whenever either changes (from a rail action or a pick seen by the timer). `init` passes it as `prev` to `stateFromLayout`, so Files (not Changes) and the last Git side come back after a restart. Pages are never kept.
- **Start:** `init` selects `views` → `terminals` when another child is picked (a page is never restored; `pages` starts empty), then publishes the state read from `layout()` and `rail.state`.
- **Timer:** one `cx.timer.every(500)`. It rebuilds the state from `layout()`, keeps it (writing `rail.state` when `side` or `git` changed) and publishes it when it changed, so picks made outside the rail reach `nav.view`. While a page is shown it reads `focused()`: a page picked outside the rail gets its `focus` there; a `space` or `tab` different from `focus` (`focusChanged`, null on either side is no change) dispatches `focus-change`. With Terminals shown it never calls `focused()`.
- **Clicks:** every icon stops the left mouse-down (`.on_mouse_down("left", stop_propagation)`), because the `rail` block is a window drag area (`window_drag: true`), then acts in `on_click`.
- **Commands** (`nextCommand()`, with or without the `dg-nav.` prefix): `view:<id>`, `close-page:<page>`, `close` and `toggle-side`; anything else is ignored.

## Two shapes

`shapeOf(layout())` (`nav.js`) is `"panel"` when the tree has the nodes `panel-body` and `nav` (layout `dg-workbench-layout`, the default), else `"rail"` (layout `dg-workbench-layout-rail`). `SHAPES[shape]` = `{stack, fold, sides, pages}`: `rail` = `sidebar-body`, `sidebar`, `SIDE_IDS`, `PAGE_IDS`; `panel` = `panel-body`, `panel`, sides `files`, `changes`, `prs`, `tasks`, `inbox`, `skills`, pages `dashboard`, `usage` (no `spaces`; `panelOf` still maps `files` to `changes`, so `panel-body` has no `files` child). `pagesOf(shape)` = `SHAPES[shape].pages`; `reduce` and `stateFromLayout` use it instead of `PAGE_IDS`, so in `panel` `view:skills` selects `skills` in `panel-body` and shows `panel`, never a page, and a `views` pick of `skills` (an old `.state`) reads as Terminals. `initialState`, `reduce`, `layoutOps` (fourth argument) and `stateFromLayout` (third, default `shapeOf(tree)`) take the shape, default `"rail"`, so every rail call means what it did.

- `panel` starts `{side: "changes", collapsed: true}`. `view:spaces` and a Spaces click act as `view:terminals`. Opening the panel (`collapsed` true → false) always selects the side's child in `panel-body`, since the panel may have been folded on another child. A `prev.side` the shape can't show (Spaces) is ignored when reading the layout; `rail.state` is shared by both shapes.
- `main.js` keeps `this.shape`; `init` and the 500 ms timer compute it, and on a change (a switch that keeps the instance) `reset` re-reads the state with no page open, as `init` does.
- Drawing: `rail` draws the rail above; `panel` draws the strip: an `h_flex` row (`id` `strip`, `px(6)`, `justify_end`, `chrome` background, bottom border like the tab bar) of `visibleItems("panel", hidden)` (`itemsOf("panel")`: `ITEMS` without `spaces`, with `skills` as a new object of `kind: "side"`; 7 items, `STRIP_WIDTH` = 264 = 7 x 36 + 2 x 6), each `w(36).h_full()` with id `strip-<id>`, the same icon, tooltip, click and badges, and a 20x2 `accent` bar at the bottom of the current item (open panel and Terminals, or the shown page). No Spaces pin.

## Hidden items

`style.settings.navHidden` (written by the Style page of dg-settings, Rail and strip; saved in `<appHome>/data/style/settings.json`, which `init` seeds into `style.settings`) is an array of item ids. `hiddenOf(raw)` = the `ITEMS` ids, in `ITEMS` order, that `raw.navHidden` contains when it is an array, else `[]` (unknown ids such as `settings` drop out). `visibleItems(shape, hidden)` = `itemsOf(shape)` without them. `render` draws `visibleItems("rail", hidden)` split by `kind` (the divider only when both groups are non-empty) or `visibleItems("panel", hidden)`; Settings and Add machine are not items and are always drawn. The 500 ms timer first compares `JSON.stringify(hiddenOf(shared("style.settings")))` with `this.hiddenKey` and calls `cx.notify()` on a change. Hidden is not drawn only: keys, `dg-nav.view:<id>`, the model and `nav.view` are unchanged.

## Built from

Files in `mods/dg-nav/`:
- `mod.json`: `{ "place": "none", "title": "Rail" }`.
- `main.js`: the `Rail` view (default export): the icons and pins, the command loop (`close` resolved here), the 500 ms timer, `rail.state`.
- `nav.js`: pure: `ITEMS` (`{id, label, kind: "side"|"page", key, icon}` in rail order: spaces, files, git, tasks, inbox, dashboard, usage, skills), `SIDE_IDS` (the side ids, not the rail items: `spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`), `GIT_IDS`, `PAGE_IDS`, `itemOf`, `groupOf`, `CAPS`, `DEFAULT_WIDTH`, `SHAPES`, `pagesOf`, `shapeOf`, `itemsOf`, `hiddenOf`, `visibleItems`, `STRIP_WIDTH`, `panelOf`, `initialState`, `parseCommand`, `reduce`, `layoutOps`, `focusChanged`, `findNode`, `stateFromLayout`, `navView`, `sameView`, `tooltipOf`, `inboxBadge`, `spacesBadge`, `usageCritical`.
- `icons/dashboard.svg`, `icons/usage.svg`, `icons/skills.svg`.

Tests (`bun test dg-nav/tests`): `nav.test.mjs` (the model: actions, Git and `view:git`, open and close of page tabs, layout commands, the Files/Changes tie, `rail.state` as `prev`, focus, badges and pins, tooltips) and `layout.test.mjs` (reads `setup/main-folders-rail.json`, the rail layout, `setup/main-folders.json`, the right-panel layout, and `setup/keys.json`; for the rail layout: root `rail`, `sidebar`, `work`; the rail 44 px pinned, `dg-nav`, `window_drag`; `sidebar` 280 px, min 220, max 480, resizable; `sidebar-body` children and mods; `brand` on `dg-workspace-chrome`; `work` children `tabs`, `views`, `status`, `tabs` 42 px on `dg-tabs` with `window_drag`; `views` children `terminals`, `dashboard`, `usage`, `skills`; `terminals` = `work-body` only; one `dg-changes`; no `nav`, `side`, `panel`, `sidebar-footer`; the `ctrl-space`, `ctrl-w` and `ctrl-shift-w` keys; the gallery copies). They read the layout as JSON, so they pass without the named mods installed.

Imports: `gpui-kit` (`View`, `div`, `image`, `svg`), `gpui-base` (`v_flex`, `h_flex`), `herdr` (`theme`, `run`, `layout`, `shared`, `setShared`, `nextCommand`, `checking`, `focused`, `updates`, `appHome`, `readTextFile`, `spaces`); `./look.js` (`style`). `init` skips the layout reads, the command loop and the timer when `checking()`.

Herdr commands via `run`: `layout.select {stack: "sidebar-body" | "views", child}`, `layout.hide {id: "sidebar"}`, `layout.show {id: "sidebar"}`, `tab.close {id, confirmed: true}` (`dg-nav.close` with Terminals shown), `mod.open {name: "dg-settings" | "machine-add"}`.

`shared()` keys:
- Written: `nav.view` = `{id, side, collapsed, pages, at}`.
- Read: `inbox.count` (`{needsYou, alerts}`, from dg-inbox), `prs.count` (`{attention, review, failingCi, changesRequested}`, from dg-status-bar), `agents.attention` (`{blocked, done, count}`, from dg-agents), `status.signals` (`usage: [{level}]`, from dg-status-bar), `style.settings` (seeded from the Style page's file when absent). Each is absent until its mod publishes it: no pin.

## Watch out

- **Runs programs**: none. **Network**: none. **Files**: none (reads the Style page settings once; `localStorage` key `rail.state`).
- **Layout ids are its contract**: `rail`, `sidebar`, `sidebar-body` (children `spaces`, `changes`, `prs`, `tasks`, `inbox`) and `views` (children `terminals`, `dashboard`, `usage`, `skills`) in the rail layout; `nav`, `panel`, `panel-body` (children `changes`, `prs`, `tasks`, `inbox`, `skills`) and `views` (children `terminals`, `dashboard`, `usage`) in the right-panel layout. Renaming one in the layout breaks the matching command silently.
- The `spaces` panel of `sidebar-body` holds the `dg-spaces` block, also with id `spaces` (the tree the spike proved). `layout.select` names the stack, so it is not ambiguous; a `layout.hide {id: "spaces"}` would be.
- After a restart, Files and Changes (both the `changes` panel) come apart through `rail.state`; without it (a first start, cleared storage) the panel comes back as Changes.
- `ctrl-w` and `ctrl-shift-w` are `dg-nav.close`: with no dg-nav in the layout they do nothing.
- Hidden panels and pages keep running their timers (Herdr does not pause a hidden stack child). A page's mod that polls should check `shared("nav.view")?.id`, and a side panel's `side` and `collapsed`, and skip work while not shown.
- Depends on sibling mods only for content: the panels' and pages' mods, the page tabs drawn by `dg-tabs` from `nav.view.pages`, `inbox.count` from `dg-inbox`, `prs.count` and `status.signals` from `dg-status-bar`, `agents.attention` from `dg-agents`, and icons from their folders.
- No keys.json entry is required; the author's binds `ctrl-space 1` to `ctrl-space 8` to `dg-nav.view:<id>` in rail order (spaces, files, git, tasks, inbox, dashboard, usage, skills), `ctrl-space 9` to `dg-nav.view:prs`, `ctrl-space 0` to `dg-nav.toggle-side`, and `ctrl-w` / `ctrl-shift-w` to `dg-nav.close`.
