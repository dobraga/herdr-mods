# Rail

Switch panels and open full pages from one slim icon column.

![Rail: the icon column with the Git panel open in the side bar](preview.png)

You get one 44 px column at the window's left or right edge instead of a stack of buttons. Its top icons pick what the side bar shows: Spaces, Files, Git, Tasks and Inbox (the ones you place in the left side bar). Below a line, icons open Dashboard, Usage and Skills as page tabs, edge to edge under the tab bar. A terminal tab or any side icon brings the terminals back. This is the Rail preset of `dg-workbench-layout`; Settings > Style > Layout places the nav as a left rail, a right rail (`railR`), a strip in the tab bar, or off (No icons: open panels with `ctrl-space 1` to `9`).

## Highlights

- **One click per panel.** Spaces, Files, Git, Tasks and Inbox pick the side bar's panel; a second click on the picked icon folds the bar.
- **Pages open as tabs.** Dashboard, Usage and Skills get a page tab: italic while it is a preview, kept when you double-click it.
- **Badges for what needs you.** A red count of agents waiting for you and of Inbox items, and a dot on Usage when a plan limit is critical.
- **A key for every icon.** `ctrl-space 1` to `9` and `dg-nav.view:<id>` open any panel or page, even a hidden one.
- **Hide what you do not use.** Settings > Style > Layout sets each panel to Left, Right, Centre or Off.

## Quick start

1. Install the mod (see below) and use `dg-workbench-layout`, which has the `rail`, `sidebar-body` and `views` nodes described under Install. Settings > Style > Layout builds the tree from your placements (`compose.js`), so you rarely edit it by hand.
2. Open Herdr. The rail shows Spaces picked and the side bar shows your spaces and agents.
3. Click Git: the side bar shows the changes and the terminals stay in the main area. Click Git again to fold the side bar, once more to open it. Click Usage: a Usage page tab opens and the page fills the area under the tab bar; click a terminal tab or any side icon, or switch tab or space, to go back to the terminals (the page tab stays). Close it with its × or `ctrl-w`.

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
- a stack `views` in the main area whose children are `terminals` and the pages `dashboard`, `usage`, `skills`, under the `tabs` block (dg-tabs), so the tab bar stays on top of every page.

See `layouts/dg-workbench-layout.json` in [dg-workbench-layout](../dg-workbench-layout) for the Workbench tree; the Rail preset is `PRESETS.rail` in `mods/dg-nav/compose.js`. Keys (optional):

```json
"ctrl-space 1": "dg-nav.view:spaces",
"ctrl-space 0": "dg-nav.toggle-side",
"ctrl-w": "dg-nav.close"
```

</details>

## Usage

- **Side icons** (Spaces, Files, Git, Tasks, Inbox): a click shows that panel in the side bar and opens the side bar if it was folded; a page that is shown stays shown. A click on the icon already picked folds the side bar; the next click opens it again.
- **Git** groups Changes and PRs: its panel has a Changes · History · PRs chip row, and the icon (or `dg-nav.view:git`) opens the one you used last (Changes at first); `dg-nav.view:changes` and `dg-nav.view:prs` open a given chip.
- **Page icons** (Dashboard, Usage, Skills; in the right-panel layout Skills is a side item, see below): a click opens that page as a page tab and shows it under the tab bar; a click on an open page focuses its tab instead of opening a second one. The side bar stays as it is. Switching tab or space, or clicking a terminal tab, returns to the terminals; a page opens as a **preview** (italic tab, like a file preview): opening another page replaces it; going back to the terminals keeps it open. Double-click its tab to pin it; a pinned page stays open until closed with × or `ctrl-w`. `dg-nav.pin-page:<id>` pins from the command line.
- **Settings** opens Settings (a dot shows when an update is ready); **Add machine** opens the machine dialog.
- **Hide icons:** the Layout group in Settings > Style turns panels Off (a hand-edited `navHidden` in the style settings still works). A hidden item is not drawn on the rail or the strip; its `ctrl-space` key and `dg-nav.view:<id>` still open it. The divider shows only when both groups have an icon. Settings and Add machine cannot be hidden.
- **Marks:** the picked side icon (Git for Changes and PRs) has an accent bar on its left edge while the side bar is open and the terminals are shown, and a lighter color only while folded or under a page; the shown page's icon has the bar. Hover any icon for its name and key.
- **Badges (pins):**
  - Spaces: a red count of the agents that need you (blocked, or finished and not looked at yet), from `agents.attention`. Hidden while the Spaces panel itself is on screen (picked, side bar open, terminals shown).
  - Git: no badge; the PRs chip (in dg-prs and dg-changes) shows the open PR count (`prs.count.total`).
  - Inbox: a red count of the items that need you plus the alerts.
  - Usage: a red dot when a plan limit is critical.
- **Side bar width:** drag its right edge, from 220 to 480 px. Herdr keeps the width, the picked panel and the fold in `layouts/.state` (seen across layout switches); the rail keeps Files apart from Changes and the last Git side in `localStorage` (`rail.state`). Pages are never restored: the rail starts on the terminals with no page tabs.

Ids for `dg-nav.view:<id>` and the keys:

| id | what it does | key |
|---|---|---|
| `spaces` | side bar: spaces and agents | `ctrl-space 1` |
| `files` | side bar: dg-changes in Files mode | `ctrl-space 2` |
| `git` | side bar: Git on its last chip (`changes` or `prs`) | `ctrl-space 3` |
| `tasks` | side bar: tasks | `ctrl-space 4` |
| `inbox` | side bar: inbox | `ctrl-space 5` |
| `dashboard` | page tab: dashboard | `ctrl-space 6` |
| `usage` | page tab: usage | `ctrl-space 7` |
| `skills` | page tab: skills (right-panel layout: the panel on Skills) | `ctrl-space 8` |
| `prs` | side bar: Git on the PRs chip | `ctrl-space 9` |
| `changes` | side bar: Git on the Changes chip (dg-changes in Changes mode) | none |
| `terminals` | main area: terminals; side bar and page tabs untouched | none |
| `chat` | side bar: agents by project (Chat list only) | `ctrl-space 1` with the Chat list |

- A side id (`git` included) also opens a folded side bar and leaves a shown page alone; it never folds. A page id opens its page tab, or shows it again when it is already open. Unknown ids are ignored.
- `dg-nav.close-page:<page>` closes that page tab. When it was shown, the page tab on its left is shown, else the one on its right, else the terminals (the terminal tab you had).
- `dg-nav.close` (`ctrl-w` and `ctrl-shift-w`) closes the shown page tab, or, with the terminals shown, the active terminal tab (`tab.close`, confirmed).
- `dg-nav.toggle-side` (`ctrl-space 0`) folds or opens the side bar and leaves the main area alone.
- Other mods read `shared("nav.view")` = `{id, side, collapsed, pages, at}`: `id` is the shown page or `terminals`, `side` the picked side id (`spaces`, `files`, `changes`, `prs`, `tasks`, `inbox`), `collapsed` true while the side bar is folded, `pages` the open page tabs `[{id, label, icon}]` in open order.

## Right-panel layout

The window buttons (minimize, maximize, close) sit at the far right of the tab bar in their own 88 px block `winctl` (`dg-nav` with `content.props.part: "window"`); the `tabs` block sets `props.window: false` so `dg-tabs` does not draw them twice. The tab bar's `+` stays with the tabs.

The home side bar can end with a 36 px footer block `sidebar-foot` (`dg-nav` with `content.props.part: "foot"`). Three rows of Settings > Style > Layout fill it: **Where the server picker sits** and **Where the profile picker sits** (each Top of the side bar, Foot of the side bar or Bottom of the icon column) and **Where Settings and Add machine sit** (Foot of the side bar, Bottom of the icon column). Any of them can share a spot. Bottom of the icon column needs the rail (left or right edge); without it the choice falls back to the foot. In a Spaces home, Top keeps that picker in the Spaces list (the machine chips or dropdown in its header, the profile pills under it); at the foot or in the column dg-nav draws a compact button instead (the profile's letters, the server's letters; the server button only with a machine besides this computer), Spaces hides that picker, and each pick is handed to Spaces (`space-folders.machinePick`, `space-folders.profilePick`). In a Chat home, Top is a `sidebar-head` block above the list. Where the server button sits next to Settings, Add machine is in its popup instead of a + button.

With the nav set to Top (the Workbench preset), Spaces and agents stay in the left column and dg-nav is a 264 px icon **strip** at the right end of the tab bar instead of the rail. The strip has the same items without Spaces (Files, Git, Tasks, Inbox, then Dashboard, Usage, Skills), the same tooltips, clicks, Git and Inbox pins and Usage dot, and the accent bar at the bottom of the current item. Side items open the **right panel** on their tool; a click on the current one with the terminals shown folds the panel. Pages open as page tabs left of the panel, which stays. Icons hidden in Settings > Style > Rail and strip are left out and the rest stay at the right end.

- **Skills** opens where it is placed: in the right panel (the last child of `panel-body`), like a side item (a second click folds the panel), or as a page tab when placed Centre. `ctrl-space 8` does the same.

- `ctrl-space 1` (`dg-nav.view:spaces`) opens the home list (Chat or Spaces) wherever it is placed; with the list always on screen it returns to the terminals.
- `ctrl-space 0` (`dg-nav.toggle-side`) folds or opens the right panel when there is one, else the left side bar; `collapsed` in `nav.view` means that fold is hidden.
- No Spaces pin: the agents list is always visible.
- The other keys and commands work as on the rail. dg-nav reads the placement from the tree (`featuresOf`) and redraws after the layout changes.

## Chat list

With the Chat list (the Chat preset, Settings > Style > Layout > Home list) the rail is an icon bar for your agents. dg-nav finds it from its nodes: a block `chat` (the agents by project, `dg-herd`) sits where Spaces would.

- **Icons:** Chat (`ctrl-space 1`, `dg-nav.view:chat`), then Files, Git and Tasks as on the rail. No Spaces, Inbox or page icons: `dg-nav.view:spaces`, `view:inbox` and page ids do nothing here. A click on the picked icon folds the side bar, as on the rail.
- **Chat badge:** a red count of the blocked agents (published by dg-herd as `herd.blocked`), on the selected machine, or on every machine while none is selected.
- **Server button** (where the server picker sits, after the profile button when both share a spot; next to Settings it replaces Add machine): two letters (`PC` for this computer, else the first two letters of the machine name), a green dot when that machine is online, and an accent count of the agents waiting on every other machine.
- **Server popup:** click the button for one row per machine (this computer first, then the others by name), each with `<n> waiting · <m> projects` or `offline` and a green or grey dot, the selected one marked, then **Add machine**. Pick an online machine to show its agents, files, git and tasks: it selects that machine's first space. An offline row does nothing. A click outside closes the popup. In a Spaces home the rows read `<m> projects` or `offline`, an offline machine can be picked, and the pick goes through `space-folders.machinePick`.
- **Follows you:** selecting a space on another machine (a row, a tab, a key) switches the server button to that machine. A machine you picked that has no space yet stays selected, so New can open a folder there.
- The selected machine is the same `space-folders.machine` the Agents, Tasks, PRs, Inbox and status bar mods read. With only this computer known, nothing is filtered.

## Requirements

- A layout with the nodes above (the tab bar is `dg-tabs`; the panels and pages name `dg-spaces`, `dg-agents`, `dg-workspace-chrome`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-inbox`, `dg-dashboard`, `dg-usage` and `dg-skills`).
- No programs, no network and no files of its own (one `localStorage` key, `rail.state`).
- The Chat list names `dg-herd` (the `chat` panel and the Chat badge's count), `dg-changes`, `dg-prs` and `dg-tasks`.
- Side icons come from other mods by path (`workspace-chrome`, `dg-prs` for Git, `dg-tasks`, `dg-inbox`); a missing one leaves the icon blank. The three page icons and the Chat icon ship in `mods/dg-nav/icons/`.

See [RECIPE.md](RECIPE.md) for how it is built.
