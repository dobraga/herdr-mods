# Nav

A block at the top of the sidebar that picks the main area's view. The main area is one stack of full-page views (Terminals, Changes, PRs, Tasks, Inbox, Dashboard, Usage, Skills), and Nav is the only mod that knows its layout ids: other mods open a view with `run("dg-nav.view:<id>")` and read the shown one from `shared("nav.view")`.

## What you see

A vertical list on the sidebar's `chrome` background, 13px text, 6px top and bottom padding, 8px side padding.

- **Section header** (24px): a 12px chevron (`chevron-down` open, `chevron-right` folded), the name in 11.5px medium muted text (foreground on hover), and when folded a dim count of its views.
- **View row** (28px, radius 6): a 14px icon, the label, then at the right:
  - Inbox: a red pill with the `needsYou` count when above 0.
  - Usage: a 7px red dot when a plan limit is critical.
  - Terminals: a 20px `split` button (`panel-right` icon), outlined in `accent` with a `selected` fill while the split is shown, else `border` outline; tooltip "Toggle the Changes split".
  - The shown view's row has the `selected` fill and foreground text; others are muted, `hover` on hover.
- **Narrow** (block narrower than 120px, the sidebar rail): no headers; each view is a 32px icon button with its label as tooltip, a 9px separator line between sections, and the Inbox count as a 7px red dot on the icon's corner.
- **Section menu** (popup 200x172, `popover` background, 30px rows): `Move up`, `Move down`, `Rename…`, `New section…`, `Delete section`; an item that can't apply is dim and inert.
- **View menu** (popup 200 wide): a muted caption `Move to section`, then one row per section; the view's own section is dim with a `✓`.
- **Rename dialog** (dialog 360 wide, 20px padding): title `Rename section` or `New section`, a `Name` field (34px, framed in `input`), `Cancel` and `Save` (`Add` for a new one). Enter saves, Esc closes.

Icons (paths of other mods' assets, no svg of its own): Terminals `mods/workspace-chrome/terminal.svg`, Changes `mods/dg-changes/changes.svg`, PRs `mods/dg-prs/pull-request.svg`, Tasks `mods/dg-tasks/tasks.svg`, Inbox `mods/dg-inbox/inbox.svg`, Dashboard `mods/workspace-chrome/layers.svg`, Usage `mods/workspace-chrome/clock.svg`, Skills `mods/dg-skills/loadout.svg`; chevrons and `panel-right.svg` from `mods/workspace-chrome/`.

## How it behaves

- Click a row: `layout.select {stack: "views", child: <id>}`, then `shared("nav.view")` = `{id, at}` (set only when the id changes).
- The shown view is read from `layout()` (the `views` stack's `active`), not assumed: Herdr keeps the last pick across restarts. Each render publishes it to `nav.view` when it differs, so a pick made elsewhere is reflected too. Without a `views` stack the nav still draws and the selects do nothing.
- Split: the hidden column `side` beside the terminal pane. On Terminals the button (or `dg-nav.toggle-split`) runs `layout.toggle {id: "side"}`; from another view it selects `terminals` and runs `layout.show {id: "side"}`. Without a `side` node the button is not drawn.
- Height: every render computes `navHeight(model, narrow)` (6+6 padding, 24 per header, 28 per row, 9 per separator) and runs `layout.resize {id: "nav", px}` when it differs from the last one sent. The default model is 308px, the `px` in the layout file.
- Narrow comes from `on_size_change` on the root (width under 120px).
- Clicks on headers, rows and the split button stop the left mouse-down, because the `nav` block is a window drag area (`window_drag: true`): the tab bar's drag area is hidden on every view but Terminals.
- Commands (`nextCommand()`, with or without the `dg-nav.` prefix): `view:<id>`, `toggle-split`, `next-view`, `prev-view` (the nav order, wrapping), and the model ops `fold:<section>`, `section-up:<section>`, `section-down:<section>`, `rename:<section>:<name>`, `add-section:<after>:<name>`, `delete-section:<section>`, `move-item:<view>:<section>`. Args split on the first two colons, so a name may hold colons. Unknown views and ops are ignored.
- Copies: the sidebar block is the main copy; it alone reads `nextCommand()` and writes the file. Menus and the rename dialog are overlay copies of this mod (`openOverlay({mod: "dg-nav", props: {sectionMenu | itemMenu | rename, after}})`); `init` returns early for them, and they send each change back as `run("dg-nav.<op>:<args>")`. Header clicks also go through `run("dg-nav.fold:<id>")`.
- No timers.

Model (`nav.js`): sections `{id, name, folded, items: [viewId]}`. Defaults: Work (terminals, changes, prs, tasks), Agents (inbox, dashboard), Insights (usage, skills). `normalize` drops unknown and repeated views and sections without an id, names a nameless section `Section`, and appends every missing view to the last section, so `terminals` is always present; no usable section gives the defaults. `deleteSection` moves the views to the section above (on top of the one below for the first) and never deletes the last section. `addSection` inserts an empty section after the given one with id `s1`, `s2`, … and name `New section` when blank. `moveItem` appends to the target. `renameSection` trims and ignores a blank name.

## Built from

Files in `mods/dg-nav/`:
- `mod.json`: `{ "place": "none", "title": "Nav" }`.
- `main.js`: the `Nav` view (default export): rows, menus, rename dialog, the command loop, saving.
- `nav.js`: pure model: `VIEWS` (id, label, icon), `VIEW_IDS`, `viewInfo`, `DEFAULT_SECTIONS`, `defaults`, `normalize`, `parseNav`, `serializeNav`, `toggleFold`, `moveSection`, `moveItem`, `renameSection`, `addSection`, `deleteSection`, `rows(model, narrow)`, `navHeight(model, narrow)`, `parseCommand`, `viewOfCommand`, `applyCommand`, `viewOrder`, `stepView`, `inboxBadge`, `usageCritical`.

Tests (`bun test dg-nav/tests`): `nav.test.mjs` (the model) and `layout.test.mjs` (reads `setup/main-folders.json` and `setup/keys.json`: the `nav` block after `brand` sized `navHeight(defaults())`, the `views` stack's children in `VIEWS` order with their mods, the hidden `side` with `dg-changes` `props.side`, the `ctrl-space 1..8` keys, and the gallery copies). They read the layout as JSON, so they pass without the named mods installed.

Imports: `gpui-kit` (`View`, `div`, `svg`), `gpui-base` (`h_flex`, `v_flex`, `InputState`, `Input`), `fs/promises` (`mkdir`), `herdr` (`theme`, `run`, `layout`, `shared`, `setShared`, `nextCommand`, `checking`, `appHome`, `readTextFile`, `writeTextFile`, `openOverlay`, `closeOverlay`, `props`, `notify`). `init` skips the file and the command loop when `checking()`; `InputState.new` runs only in `init` (the rename dialog).

Herdr commands via `run`: `layout.select {stack: "views", child}`, `layout.show {id: "side"}`, `layout.toggle {id: "side"}`, `layout.resize {id: "nav", px}`, and `dg-nav.<op>` to itself.

`shared()` keys:
- Written: `nav.view` = `{id, at}` (the shown view), `nav.model` = the sections (main copy; overlays read it).
- Read: `inbox.count` (`needsYou`, from dg-inbox), `status.signals` (`usage: [{level}]`, from dg-status-bar; absent until it publishes it).

File: `~/.config/herdr-app/data/nav/nav.json` = `{version: 1, sections}`, read once at start (missing or broken: defaults), written after each model op. The write's expected content is the text last read or written; when another window changed it meanwhile the write is retried once against the file's current text. A failed save shows a `Nav not saved` warning toast.

## Watch out

- **Runs programs**: none. **Network**: none. **Files**: only `~/.config/herdr-app/data/nav/`.
- **Layout ids are its contract**: `nav`, `views` (children `terminals`, `changes`, `prs`, `tasks`, `inbox`, `dashboard`, `usage`, `skills`) and `side`. Renaming one in the layout breaks the matching command silently.
- Views that are hidden keep running their timers (Herdr does not pause a hidden stack child). A view's mod that polls should check `shared("nav.view")?.id` and skip work while it is not shown.
- Depends on sibling mods only for content: the views' mods, `inbox.count` from `dg-inbox`, `status.signals` from `dg-status-bar`, and icons from their folders.
- No keys.json entry is required; the author's binds `ctrl-space 1` to `ctrl-space 8` to `dg-nav.view:<id>` in the default order.
