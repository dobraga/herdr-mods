# dg-workbench-layout

A Herdr layout built on the shipped `main` layout: a sidebar with a nav, spaces and agents on the left, a main area that shows one full-page view at a time (terminals with their tab bar, changes, PRs, tasks, inbox, dashboard, usage, skills) and a status bar at the bottom. Everything except the brand header, the pane header and the new-chat menu comes from the `dg-*` mods in this repo.

![dg-workbench-layout](preview.png)

## What you see

- Window: `titlebar: none`, traffic lights at `[12, 16]`, `canvas` background, terminal padding `[14, 12]`, 1px `border` dividers.
- Left column (`sidebar`, 268px, min 44, max 480, `chrome` background, not resizable):
  - `brand`, 46px, draggable window area: shipped `workspace-chrome`.
  - `nav`, 308px (the mod resizes it to fit its rows), draggable window area: `dg-nav`.
  - Two equal blocks (weight 1, min 90px): spaces (`dg-spaces`), then agents (`dg-agents`).
  - `sidebar-footer`, 69px: `dg-workspace-chrome` with `props {footer: true}`.
- Middle column (`work`):
  - `views`, a stack (weight 1) with one child shown at a time, `terminals` by default. Its children, in order:
    - `terminals`, a column: `tabs`, 42px, draggable window area: `dg-tabs`; then `work-body`, a row (8px padding and gap) of `main` and `side`.
    - `main`: the active tab's terminals. Panes have an 8px gap, 10px radius, `background` fill, 1px `border`, and a 1px `accent` border when focused; a lone pane keeps its frame (`lone: true`). Each pane has a 30px header, always visible at the top, drawn by the shipped `pane` mod.
    - `side`, right of `main`, hidden, 368px (min 280, max 900): the split, a second `dg-changes` with `props {side: true}`.
    - `changes` (`dg-changes`; its Files, Changes and History tabs are one mod), `prs` (`dg-prs`), `tasks` (`dg-tasks`), `inbox` (`dg-inbox`), `dashboard` (`dg-dashboard`), `usage` (`dg-usage`), `skills` (`dg-skills`): one block each, full size.
  - `status`, 28px, under the views: `dg-status-bar`.
- A floating block `new-chat-commands` anchored at the bottom start, showing shipped `new-chat` with `props {role: "commands"}`. `terminal_menu` is `chat-menu`.
- A floating block `session-restore` anchored at the bottom end, showing `dg-session-restore`. It draws nothing until a restart stops Claude sessions; then a card offers `Resume all` (types `claude --resume <id>` into the restored shells) and `Dismiss`.
- Toasts come from `dg-desktop-toast` (`toast` key of the root).

## How it behaves

- Agent status (working, blocked, done, idle) shows in the agents list and the status bar through `dg-agents` and `dg-status-bar`; `dg-inbox` collects questions and notifications and `dg-desktop-toast` raises desktop notifications.
- `dg-nav` picks the view (`layout.select {stack: "views"}`) and shows or hides `side`; every other mod opens a view through `dg-nav.view:<id>`. Each view mod follows the focused pane's folder, so every space shows its own files, changes and PRs.
- The keys that go with it are in `keys.json` (for example `ctrl-space 1` to `ctrl-space 8` the views, `ctrl-p` Quick Open, `ctrl-t` new tab, `ctrl-,` Settings, `alt-up` / `alt-down` next and previous space). Merge them into yours.
- The sidebar cannot be dragged to resize (`resizable: false`); the `side` split can (280 to 900px).

## Built from

- Layout file: `layouts/dg-workbench-layout.json` (`cloned_from` shipped `main` 0.1.10). Its keys are in `keys.json`, under `layout:dg-workbench-layout`.
- Shipped mods: `workspace-chrome` and `pane`. `new-chat` and `chat-menu` come from [herdr-chat](https://github.com/dobraga/herdr-chat) (the floating new-chat block and the terminal menu).
- Mods from this repo (each is a folder of this repo, with its own `RECIPE.md`: `https://github.com/dobraga/herdr-mods/tree/main/<name>`; install them first): `dg-nav`, `dg-spaces`, `dg-agents`, `dg-workspace-chrome`, `dg-tabs`, `dg-files` (for icons and the tab menu), `dg-changes`, `dg-prs`, `dg-skills`, `dg-tasks`, `dg-inbox`, `dg-dashboard`, `dg-usage`, `dg-status-bar`, `dg-desktop-toast`, `dg-session-restore`. Opening files needs `dg-file-view`, Quick Open `dg-file-picker`, the + buttons `dg-new-tab` and `dg-new-menu`, and the Settings rows `dg-settings`.
- Nodes: root row, `sidebar` column (`brand`, `nav`, `sidebar-lists` column, `sidebar-footer`), `work` column (`views` stack of `terminals` column (`tabs`, `work-body` row of `main` + `side` column) and the blocks `changes`, `prs`, `tasks`, `inbox`, `dashboard`, `usage`, `skills`; then `status`).

## Watch out

- The layout references mods by name: the `dg-*` folders must exist in `~/.config/herdr-app/mods/` before switching, or Herdr shows its own layout and says which mods are missing. `new-chat` (herdr-chat) counts: without it the layout does not load.
- `dg-prs` runs `gh`/`git` and `dg-tasks` runs a background service; read their recipes before adding.
- The stack has no built-in switcher: `dg-nav` (its rows, its `dg-nav.view:<id>` command and the author's keys) chooses which view is shown. Herdr remembers the last pick in `layouts/.state`, so the layout may open on a view other than Terminals.
- A hidden view's mod keeps its timers running; the tab bar's drag area is hidden with the Terminals view, so `brand` and `nav` are the window's drag areas on the other views.
- Written against Herdr 0.1.10 layouts.

## Done when

- `herdr-app check` passes for every `dg-*` mod and `layout.error` is empty after the layout is copied to `layouts/`.
- `layout.switch {name: "dg-workbench-layout"}` shows the sidebar with the nav, the Terminals view and the status bar described above.
- Clicking each nav row shows its view full size; `ctrl-space 1` brings back the terminals, and the `split` button shows `side` beside them.
- Focusing a terminal in another repo changes what the Changes view lists (its Files tree, changes and history).
