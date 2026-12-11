# dg-workbench-layout

A Herdr layout built on the shipped `main` layout: an icon rail at the left edge, a side bar beside it that shows one panel at a time (spaces and agents, files, changes, PRs, tasks, inbox), a main area with the terminals and their tab bar or a page over them (dashboard, usage, skills), and a status bar at the bottom. Everything except the pane header and the new-chat menu comes from the `dg-*` mods in this repo.

![dg-workbench-layout](preview.png)

## What you see

- Window: `titlebar: none`, traffic lights at `[12, 16]`, `canvas` background, terminal padding `[14, 12]`, 1px `border` dividers.
- `rail`, 44px (min 44, max 44, so a drag can't widen it), draggable window area: `dg-nav`, the icon rail.
- `sidebar`, a column, 280px (min 220, max 480, `chrome` background, `resizable: true`): one stack `sidebar-body` (`spaces` by default). Its children, in order:
  - `spaces`, a column: `brand`, 46px by default (dg-workspace-chrome resizes it to the Style page's density), draggable window area: `dg-workspace-chrome`; then `sidebar-lists`, two equal blocks (weight 1, min 90px): `spaces` (`dg-spaces`), then `agents` (`dg-agents`).
  - `changes` (`dg-changes`, the only one: it serves the rail's Files and Changes), `prs` (`dg-prs`), `tasks` (`dg-tasks`), `inbox` (`dg-inbox`): one block each, full size.
- `work`, a column:
  - `views`, a stack (weight 1) with one child shown at a time, `terminals` by default. Its children, in order:
    - `terminals`, a column: `tabs`, 42px, draggable window area: `dg-tabs`; then `work-body`, a row (8px padding and gap) holding `main`.
    - `main`: the active tab's terminals. Panes have an 8px gap, 10px radius, `background` fill, 1px `border`, and a 1px `accent` border when focused; a lone pane keeps its frame (`lone: true`). Each pane has a 30px header, always visible at the top, drawn by the shipped `pane` mod.
    - The pages `dashboard` (`dg-dashboard`), `usage` (`dg-usage`), `skills` (`dg-skills`): one block each, full size.
  - `status`, 28px, under the views: `dg-status-bar`.
- A floating block `new-chat-commands` anchored at the bottom start, showing shipped `new-chat` with `props {role: "commands"}`. `terminal_menu` is `chat-menu`.
- A floating block `session-restore` anchored at the bottom end, showing `dg-session-restore`. It draws nothing until a restart stops Claude sessions; then a card offers `Resume all` (types `claude --resume <id>` into the restored shells) and `Dismiss`.
- Toasts come from `dg-desktop-toast` (`toast` key of the root).

## How it behaves

- Agent status (working, blocked, done, idle) shows in the agents list and the status bar through `dg-agents` and `dg-status-bar`; `dg-inbox` collects questions and notifications and `dg-desktop-toast` raises desktop notifications.
- `dg-nav` picks the side panel (`layout.select {stack: "sidebar-body"}`), folds and opens the side bar (`layout.hide` / `layout.show {id: "sidebar"}`) and picks the page (`layout.select {stack: "views"}`); every other mod goes through `dg-nav.view:<id>` or `dg-nav.toggle-side`. A page covers only the main area: the side bar stays beside it. Each panel follows the focused pane's folder, so every space shows its own files, changes and PRs.
- The keys that go with it are in `keys.json` (for example `ctrl-space 1` to `ctrl-space 9` the rail's icons, `ctrl-space 0` folds the side bar, `ctrl-p` Quick Open, `ctrl-t` new tab, `ctrl-,` Settings, `alt-up` / `alt-down` next and previous space). Merge them into yours.
- The side bar's right edge can be dragged (220 to 480px). Herdr keeps its width, its panel and whether it is folded in `layouts/.state`.

## Built from

- Layout file: `layouts/dg-workbench-layout.json` (`cloned_from` shipped `main` 0.1.10). Its keys are in `keys.json`, under `layout:dg-workbench-layout`.
- Shipped mods: `pane`; the rail and the brand row use icons of the shipped `workspace-chrome` by path. `new-chat` and `chat-menu` come from [herdr-chat](https://github.com/dobraga/herdr-chat) (the floating new-chat block and the terminal menu).
- Mods from this repo (each is a folder of this repo, with its own `RECIPE.md`: `https://github.com/dobraga/herdr-mods/tree/main/<name>`; install them first): `dg-nav`, `dg-spaces`, `dg-agents`, `dg-workspace-chrome`, `dg-tabs`, `dg-files` (for icons and the tab menu), `dg-changes`, `dg-prs`, `dg-skills`, `dg-tasks`, `dg-inbox`, `dg-dashboard`, `dg-usage`, `dg-status-bar`, `dg-desktop-toast`, `dg-session-restore`. Opening files needs `dg-file-view` (Quick Open is the Files tab of `dg-changes`), the + buttons `dg-new-tab` and `dg-new-menu`, and the rail's Settings icon `dg-settings`.
- Nodes: root row of `rail` block, `sidebar` column (the stack `sidebar-body` of the `spaces` column (`brand`, `sidebar-lists` column of `spaces` and `agents`) and the blocks `changes`, `prs`, `tasks`, `inbox`), `work` column (the stack `views` of the `terminals` column (`tabs`, `work-body` row of `main`) and the blocks `dashboard`, `usage`, `skills`; then `status`).

## Watch out

- The layout references mods by name: the `dg-*` folders must exist in `~/.config/herdr-app/mods/` before switching, or Herdr shows its own layout and says which mods are missing. `new-chat` (herdr-chat) counts: without it the layout does not load.
- `dg-prs` runs `gh`/`git` and `dg-tasks` runs a background service; read their recipes before adding.
- The stacks have no built-in switcher: `dg-nav` (its icons, its commands and the author's keys) chooses the panel and the page. Herdr remembers the picks in `layouts/.state`; `dg-nav` returns the main area to the terminals at start.
- The `spaces` panel and the `dg-spaces` block inside it share the id `spaces`; `layout.select` names its stack, so the rail's commands are not ambiguous.
- Hidden panels and pages keep their timers running. The rail, `brand` and the tab bar are the window's drag areas.
- Written against Herdr 0.1.10 layouts.

## Done when

- `herdr-app check` passes for every `dg-*` mod and `layout.error` is empty after the layout is copied to `layouts/`.
- `layout.switch {name: "dg-workbench-layout"}` shows the rail, the side bar on Spaces, the terminals and the status bar described above.
- Clicking each side icon shows its panel in the side bar; clicking the picked one again folds the side bar. Each page icon covers the main area; `ctrl-space 1` brings back the terminals.
- Focusing a terminal in another repo changes what the Files and Changes panels list.
