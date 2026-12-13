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

`featuresOf(tree)` (`nav.js`) reads the placement from the tree instead of a fixed shape: `nav` (`rail`, `railR` when the `rail` node is the root's last child, `top` for a `nav` node, `off` for neither), `home` (`chat` when a `chat` node exists, else `spaces`), `switcher` (`head` for `sidebar-head`, `foot` for `sidebar-foot`, else `rail`), `where` (the side, `panel` or page slot of every block), `sides`, `pages`, `leftStart` (the `sidebar` node's `hidden`). `featuresKey` is what main.js compares to see the layout change. `SHAPES[shape]` stays as the string form (`rail`, `panel`, `chat`) and `itemsOf(featuresOf(compose(PRESETS.x)))` equals `itemsOf` of the matching string, so every old call means what it did; `initialState`, `reduce`, `layoutOps` and `stateFromLayout` take either. A side item opens its own stack and fold (`sidebar-body`/`sidebar` or `panel-body`/`panel`); a lone left item opens by its fold only; opening one side bar leaves the other as is. The Workbench preset starts on `changes` with the panel folded.

- `panel` starts `{side: "changes", collapsed: true}`. `view:spaces` and a Spaces click act as `view:terminals`. Opening the panel (`collapsed` true → false) always selects the side's child in `panel-body`, since the panel may have been folded on another child. A `prev.side` the shape can't show (Spaces) is ignored when reading the layout; `rail.state` is shared by both shapes.
- `main.js` keeps `this.shape`; `init` and the 500 ms timer compute it, and on a change (a switch that keeps the instance) `reset` re-reads the state with no page open, as `init` does.
- Drawing: `rail` draws the rail above; `panel` draws the strip: an `h_flex` row (`id` `strip`, `px(6)`, `justify_end`, `chrome` background, bottom border like the tab bar) of `visibleItems("panel", hidden)` (`itemsOf("panel")`: `ITEMS` without `spaces`, with `skills` as a new object of `kind: "side"`; 7 items, `STRIP_WIDTH` = 264 = 7 x 36 + 2 x 6), each `w(36).h_full()` with id `strip-<id>`, the same icon, tooltip, click and badges, and a 20x2 `accent` bar at the bottom of the current item (open panel and Terminals, or the shown page). No Spaces pin.

## Third shape: chat

The chat home: a `chat` block (`dg-herd`, props `{role: "list"}`) in `sidebar-body` makes `home` `chat` and `view:chat` and `view:spaces` both open it (Spaces home with `stack: null` goes to terminals). With no pages, a page id, `view:inbox` or `view:ports` is unknown and returns the same state; an item placed off is not shown and its `view:` command leaves the state unchanged. A `prev.side` the placement can't show (`spaces` from `rail.state`) is ignored.

- **Items:** `CHAT_ITEMS` (not in `ITEMS`, so the rail, the strip, `hiddenOf` and their tests are unchanged): `{id: "chat", label: "Chat", kind: "side", key: 1, icon: "mods/dg-nav/icons/chat.svg"}`, then the `files`, `git` and `tasks` objects of `ITEMS`. `itemsOf("chat")` = `CHAT_ITEMS`; `render` draws `visibleItems("chat", hidden)` with the rail's logo row, cells, marks and filler (all side items, so no divider). Chat cannot be hidden (it is not an `ITEMS` id); Files, Git and Tasks follow their switches.
- **Icon:** `icons/chat.svg`, 24x24 viewBox, `stroke="currentColor"`, stroke 1.8, round caps and joins, path `M4 5h16v11H9l-5 4z` (the `g-chat` symbol of the approved mockup).
- **Chat badge:** `chatBadge(shared("herd.blocked"), sel)` with `sel` = `shared("space-folders.machine") ?? null`: `sel` null sums the map's values, else `map[sel]`, each counted only when a positive number; drawn with the red pill of the other badges.
- **Server button** (`serverButton`, id `rail-server`, after Settings in place of Add machine): 40x40, `border` line (`accent` on hover and while open), radius `style().r(12)`, 13 px bold letters of the selected choice (`sel ?? ""`; `lettersOf`: `PC` for `""`, else the first two ASCII letters or digits of the name, upper case), a 9 px `ansi2` dot at its bottom right when that choice is online, and an `accent` pill at its top right = `othersPending(map, sel)` (every key but `sel ?? ""`), hidden at 0. Tooltip `Server: <label>`.
- **Popup:** a gpui `Popup` (`Popup.new("server-anchor", trigger).anchor("bottom_left")`, filled only while `this.serverOpen`) holding a 240 px card `server-popup`: one 44 px row per `serverChoices(machines(), spaces())` (28 px letters tile, `label` = `This computer` or the name, `<pendingOf> waiting · <projects> projects` or `offline`, an 8 px `ansi2` or `dim` dot, the selected row on `selected`), a line, then `Add machine` (`mod.open {name: "machine-add"}`). A click on the button toggles it; `on_mouse_down_out` on the card closes it unless the press is inside the button's bounds (kept from `on_mouse_move`); a close by that handler within 400 ms also blocks the button's reopen when the bounds were not known yet. Every row stops the left mouse-down (the rail is a window drag area).
- **Pick** (`pickServer(name)`): an unknown or offline choice does nothing. Else `setShared("space-folders.machine", pickValue(choices, name))` (the name with 2+ choices, null with one), `run("space.select", {id})` for the first space whose `machine ?? ""` is the name in `spaces()` order (none: no select), and the popup closes.
- **Follow focus** (`chatTick`, in the 500 ms timer after the shape check, chat shape only): with fewer than 2 choices the key goes back to null (no filter) and the previous machine is forgotten. Else, with an active space, `followFocus(choices, this.prevMachine, active.machine ?? "")` returns the new value when the machine differs from the previous tick's (so the first tick after `init` or `reset` seeds the key) and nothing otherwise, which keeps a machine picked with no space on it selected until a space there is selected; the key is written only when it differs. `chatTick` also returns true (the timer calls `cx.notify()`) when the key, `herd.blocked` or the choices changed. In `rail` and `panel` dg-nav never writes the key (dg-spaces does), so each layout has one writer.
- `servers.js` (pure): `serverChoices(machineList, spaceList)` = `[{name, label, letters, online, projects}]`, this computer (`name: ""`) first, then each non-null `machines()` name and each `space.machine`, unique, sorted; `online` = its `machines()` entry's `layout !== "unavailable"` (a machine known only from a space counts as online); `projects` = its spaces. `lettersOf(name)`, `pendingOf(map, name)` (`map[name ?? ""]`), `othersPending(map, sel)`, `pickValue(choices, name)` (null when offline, unknown or the only choice), `followFocus(choices, prevMachine, activeMachine)` (the active machine when it changed and there are 2+ choices, else `undefined`).

## Hidden items

`style.settings.navHidden` (read from the style settings file, no longer written by the Style page; saved in `<appHome>/data/style/settings.json`, which `init` seeds into `style.settings`) is an array of item ids. `hiddenOf(raw)` = the `ITEMS` ids, in `ITEMS` order, that `raw.navHidden` contains when it is an array, else `[]` (unknown ids such as `settings` drop out). `visibleItems(shape, hidden)` = `itemsOf(shape)` without them. `render` draws `visibleItems("rail", hidden)` split by `kind` (the divider only when both groups are non-empty) or `visibleItems("panel", hidden)`; Settings and Add machine are not items and are always drawn. The 500 ms timer first compares `JSON.stringify(hiddenOf(shared("style.settings")))` with `this.hiddenKey` and calls `cx.notify()` on a change. Hidden is not drawn only: keys, `dg-nav.view:<id>`, the model and `nav.view` are unchanged.

## Built from

Files in `mods/dg-nav/`:
- `mod.json`: `{ "place": "none", "title": "Rail" }`.
- `main.js`: the `Rail` view (default export): the icons and pins, the command loop (`close` resolved here), the 500 ms timer, `rail.state`.
- `nav.js`: pure: `CHAT_ITEMS`, `chatBadge`, `ITEMS` (`{id, label, kind: "side"|"page", key, icon}` in rail order: spaces, files, git, tasks, inbox, dashboard, usage, skills), `SIDE_IDS` (the side ids, not the rail items: `spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`), `GIT_IDS`, `PAGE_IDS`, `itemOf`, `groupOf`, `CAPS`, `DEFAULT_WIDTH`, `SHAPES`, `pagesOf`, `shapeOf`, `itemsOf`, `hiddenOf`, `visibleItems`, `STRIP_WIDTH`, `panelOf`, `initialState`, `parseCommand`, `reduce`, `layoutOps`, `focusChanged`, `findNode`, `stateFromLayout`, `navView`, `sameView`, `tooltipOf`, `inboxBadge`, `spacesBadge`, `usageCritical`.
- `servers.js`: pure: `serverChoices`, `lettersOf`, `pendingOf`, `othersPending`, `pickValue`, `followFocus` (the chat shape's server switcher).
- `icons/dashboard.svg`, `icons/usage.svg`, `icons/skills.svg`, `icons/chat.svg`.

Tests (`bun test dg-nav/tests`): `nav.test.mjs` (the model: actions, Git and `view:git`, open and close of page tabs, layout commands, the Files/Changes tie, `rail.state` as `prev`, focus, badges and pins, tooltips, `featuresOf` for each placement), `compose.test.mjs` (the builder: the presets rebuild the fixtures, every placement round-trips and is a valid tree, the repair rules, the right rail, No icons, head and foot, a non-workbench tree gives `null`), `servers.test.mjs` (choices order and dedupe, offline, letters, pending counts, `pickValue`, follow focus) and `layout.test.mjs` (the shipped `dg-workbench-layout.json` equals `layoutText(PRESETS.workbench)`; `setup/keys.json` has the one `layout:main-folders` section, the gallery `keys.json` the same under `layout:dg-workbench-layout`; the `ctrl-space`, `ctrl-w`, `ctrl-shift-w`, `ctrl-tab`, `ctrl-shift-tab` and `ctrl-p` keys). They read files as JSON, so they pass without the named mods installed.

Imports: `gpui-kit` (`View`, `div`, `image`, `svg`), `gpui-base` (`v_flex`, `h_flex`, `Popup`), `herdr` (`theme`, `run`, `layout`, `shared`, `setShared`, `nextCommand`, `checking`, `focused`, `updates`, `appHome`, `readTextFile`, `spaces`, `machines`); `./look.js` (`style`); `./nav.js`; `./servers.js`. `init` skips the layout reads, the command loop and the timer when `checking()`.

Herdr commands via `run`: `layout.select {stack: "sidebar-body" | "views", child}`, `layout.hide {id: "sidebar"}`, `layout.show {id: "sidebar"}`, `tab.close {id, confirmed: true}` (`dg-nav.close` with Terminals shown), `mod.open {name: "dg-settings" | "machine-add"}`, `space.select {id}` (a server pick, chat shape).

`shared()` keys:
- Written: `nav.view` = `{id, side, collapsed, pages, at}`; in the chat shape only, `space-folders.machine` (`""` this computer, a machine name, or null for no filter).
- Read: `inbox.count` (`{needsYou, alerts}`, from dg-inbox), `prs.count` (`{attention, review, failingCi, changesRequested}`, from dg-status-bar), `agents.attention` (`{blocked, done, count}`, from dg-agents), `status.signals` (`usage: [{level}]`, from dg-status-bar), `style.settings` (seeded from the Style page's file when absent), `herd.blocked` (`{"": n, <machine>: m}`, blocked agents per machine, from dg-herd; chat shape), `space-folders.machine` (chat shape). Each is absent until its mod publishes it: no pin.

## Watch out

- **Runs programs**: none (`machines()` needs no program). **Network**: none. **Files**: none (reads the Style page settings once; `localStorage` key `rail.state`).
- **Layout ids are its contract**: `rail`, `sidebar`, `sidebar-body`, `panel`, `panel-body`, `nav`, `views`, `chat`, `sidebar-head`, `sidebar-foot` and the block ids of the panels (`changes`, `prs`, `tasks`, `inbox`, `skills`, `dashboard`, `usage`); `compose.js` writes them and `featuresOf` reads them. Renaming one breaks the matching command silently.
- The `spaces` panel of `sidebar-body` holds the `dg-spaces` block, also with id `spaces` (the tree the spike proved). `layout.select` names the stack, so it is not ambiguous; a `layout.hide {id: "spaces"}` would be.
- After a restart, Files and Changes (both the `changes` panel) come apart through `rail.state`; without it (a first start, cleared storage) the panel comes back as Changes.
- `ctrl-w` and `ctrl-shift-w` are `dg-nav.close`: with no dg-nav in the layout they do nothing.
- Hidden panels and pages keep running their timers (Herdr does not pause a hidden stack child). A page's mod that polls should check `shared("nav.view")?.id`, and a side panel's `side` and `collapsed`, and skip work while not shown.
- Depends on sibling mods only for content: the panels' and pages' mods, the page tabs drawn by `dg-tabs` from `nav.view.pages`, `inbox.count` from `dg-inbox`, `prs.count` and `status.signals` from `dg-status-bar`, `agents.attention` from `dg-agents`, and icons from their folders.
- No keys.json entry is required; the author's binds `ctrl-space 1` to `ctrl-space 8` to `dg-nav.view:<id>` in rail order (spaces, files, git, tasks, inbox, dashboard, usage, skills), `ctrl-space 9` to `dg-nav.view:prs`, `ctrl-space 0` to `dg-nav.toggle-side`, and `ctrl-w` / `ctrl-shift-w` to `dg-nav.close`.
