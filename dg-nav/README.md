# Rail

An icon rail at the window's left edge that picks the side bar's panel and the main area's page.

The rail is a 44 px column of icons. The top six pick what the side bar beside it shows: Spaces, Files, Changes, PRs, Tasks and Inbox. Below a line, three icons cover the main area with a page: Dashboard, Usage and Skills. Settings and Add machine sit at the bottom. Terminals is the main area when no page is shown: any side icon brings it back.

## Quick start

1. Install the mod (see below) and use a layout with the `rail`, `sidebar-body` and `views` nodes described under Install (`dg-workbench-layout` has them).
2. Open Herdr. The rail shows Spaces picked and the side bar shows your spaces and agents.
3. Click PRs: the side bar shows the pull requests and the terminals stay in the main area. Click PRs again to fold the side bar, once more to open it. Click Usage to cover the main area; click any side icon, or switch tab or space, to go back to the terminals.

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

The rail has `"place": "none"`: a layout places it. It needs these nodes in the layout:

- the first child of the root, a block `rail` holding the mod, pinned at 44 px:

  ```json
  { "id": "rail", "type": "block", "size": { "px": 44 }, "min": 44, "max": 44, "window_drag": true, "content": { "mod": "dg-nav" } }
  ```

- a column `sidebar` (280 px, min 220, max 480) holding a stack `sidebar-body` whose children are the side panels, with these ids: `spaces`, `changes` (one `dg-changes` serves Files and Changes), `prs`, `tasks`, `inbox`;
- a stack `views` in the main area whose children are `terminals` and the pages `dashboard`, `usage`, `skills`.

See `layouts/dg-workbench-layout.json` in [dg-workbench-layout](../dg-workbench-layout) for the full tree. Keys (optional):

```json
"ctrl-space 1": "dg-nav.view:spaces",
"ctrl-space 0": "dg-nav.toggle-side"
```

</details>

## Usage

- **Side icons** (Spaces, Files, Changes, PRs, Tasks, Inbox): a click shows that panel in the side bar, opens the side bar if it was folded, and brings back the terminals if a page was shown. A click on the icon already picked, with the terminals shown, folds the side bar; the next click opens it again.
- **Page icons** (Dashboard, Usage, Skills): a click covers the main area with that page; the side bar stays as it is. Switching tab or space returns to the terminals.
- **Settings** opens Settings (a dot shows when an update is ready); **Add machine** opens the machine dialog.
- **Marks:** the picked side icon has an accent bar on its left edge while the side bar is open and the terminals are shown, and a lighter color only while folded or under a page; the shown page's icon has the bar. Hover any icon for its name and key.
- **Badges:** Inbox shows a red count of the items that need you plus the alerts; Usage shows a red dot when a plan limit is critical.
- **Side bar width:** drag its right edge, from 220 to 480 px. Herdr keeps the width, the picked panel and the fold in `layouts/.state` (seen across layout switches); a page is never restored (the rail starts on the terminals).

Ids for `dg-nav.view:<id>` and the keys:

| id | what it does | key |
|---|---|---|
| `spaces` | side bar: spaces and agents | `ctrl-space 1` |
| `files` | side bar: dg-changes in Files mode | `ctrl-space 2` |
| `changes` | side bar: dg-changes in Changes mode | `ctrl-space 3` |
| `prs` | side bar: pull requests | `ctrl-space 4` |
| `tasks` | side bar: tasks | `ctrl-space 5` |
| `inbox` | side bar: inbox | `ctrl-space 6` |
| `dashboard` | page: dashboard | `ctrl-space 7` |
| `usage` | page: usage | `ctrl-space 8` |
| `skills` | page: skills | `ctrl-space 9` |
| `terminals` | main area: terminals; side bar untouched | none |

- A side id also opens a folded side bar and returns to the terminals; it never folds. Unknown ids are ignored.
- `dg-nav.toggle-side` (`ctrl-space 0`) folds or opens the side bar and leaves the main area alone.
- Other mods read `shared("nav.view")` = `{id, side, collapsed, at}`: `id` is the shown page or `terminals`, `side` the picked side id, `collapsed` true while the side bar is folded.

## Requirements

- A layout with the nodes above (the panels and pages name `dg-spaces`, `dg-agents`, `dg-workspace-chrome`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`, `dg-dashboard`, `dg-usage` and `dg-skills`).
- No programs, no network and no files of its own.
- Side icons come from other mods by path (`workspace-chrome`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`); a missing one leaves the icon blank. The three page icons ship in `mods/dg-nav/icons/`.

See [RECIPE.md](RECIPE.md) for how it is built.
