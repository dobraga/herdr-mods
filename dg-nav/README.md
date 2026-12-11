# Nav

A left nav that turns the main area into full-page views.

Nav is a block at the top of the sidebar. It lists the views of the main area, grouped in sections: Terminals, Changes, PRs and Tasks under Work; Inbox and Dashboard under Agents; Usage and Skills under Insights. A click shows that view across the whole main area, above the status bar. Terminals is the tab bar and the terminal panes, with an optional Changes split beside them.

## Quick start

1. Install the mod (see below) and use a layout that has the `views` stack described under Install (`dg-workbench-layout` has it).
2. Open Herdr. The nav shows the three sections with Terminals selected.
3. Click Changes: the Changes page fills the main area. Click Terminals to go back, or press `ctrl-space 1` to `ctrl-space 8`.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-nav

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-nav
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

Nav has `"place": "none"`: a layout places it. It needs three nodes in the layout:

- a block `nav` holding the mod (it sets its own height):

  ```json
  { "id": "nav", "type": "block", "size": { "px": 308 }, "window_drag": true, "content": { "mod": "dg-nav" } }
  ```

- a stack `views` whose children are the views, with these ids: `terminals`, `changes`, `prs`, `tasks`, `inbox`, `dashboard`, `usage`, `skills`;
- optionally a hidden column `side` next to the terminal pane, for the split (the author's holds a second `dg-changes` with `props: {side: true}`).

See `layouts/dg-workbench-layout.json` in [dg-workbench-layout](../dg-workbench-layout) for the full tree. Keys (optional):

```json
"ctrl-space 1": "dg-nav.view:terminals",
"ctrl-space 2": "dg-nav.view:changes"
```

</details>

## Usage

- Click a row to show its view. The shown view is highlighted, also when Herdr restores it after a restart.
- Click a section's name to fold or unfold it.
- Right-click a section: Move up, Move down, Rename…, New section…, Delete section (its views join the section above). The last section can't be deleted, so Terminals always has a row.
- Right-click a view: Move to section.
- The `split` button on the Terminals row shows or hides the Changes column beside the terminals. From another view it goes back to Terminals with the split shown.
- Badges: Inbox shows how many items need you; Usage shows a red dot when a plan limit is critical.
- When the sidebar is narrow (the rail), only the icons show, with the name as a tooltip.
- Commands other mods and keys can run: `dg-nav.view:<id>`, `dg-nav.toggle-split`, `dg-nav.next-view`, `dg-nav.prev-view`.
- Sections and folds are saved in `~/.config/herdr-app/data/nav/nav.json`.

## Requirements

- A layout with the `views` stack above (the views name the mods `dg-tabs`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`, `dg-dashboard`, `dg-usage` and `dg-skills`).
- No programs and no network. Files outside the mod folder: only `~/.config/herdr-app/data/nav/`.
- Icons come from other mods by path (`workspace-chrome`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`, `dg-skills`); a missing one leaves the icon blank.

See [RECIPE.md](RECIPE.md) for how it is built.
