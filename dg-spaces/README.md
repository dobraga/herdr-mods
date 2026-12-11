# Space folders

![Space folders in Herdr](preview.png)

The sidebar's list of spaces, rebuilt around folders and profiles. Spaces live in collapsible, colored folders that you create, drag spaces into, or let collect spaces by folder-name rules. Git worktrees sit under their checkout, every tab of a space is listed under it (as a tree or as one compact icon line), and a row of profile chips (Personal, Work, ...) filters the whole list. Blocked and finished agents show as badges, even on a folded folder.

It replaces Herdr's own `spaces` mod.

## Quick start

1. Install the mod (see below) and restart Herdr.
2. Put it in a layout block in place of the `spaces` mod: `{ "mod": "dg-spaces" }`.
3. Click the folder-plus button in the header row (top right), name a folder, save, and set its start path or rules to collect spaces.

## Install

> Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/dobraga/herdr-mods/tree/main/dg-spaces

<details>
<summary>Install by hand</summary>

```sh
git clone https://github.com/dobraga/herdr-mods
cd herdr-mods
./install.sh dg-spaces
```

This links the mod into `~/.config/herdr-app/mods`; `git pull` updates it.

The mod has `"place": "none"`, so it needs a slot in a layout. The sidebar block looks like this:

```json
{ "id": "spaces", "type": "block", "content": { "mod": "dg-spaces" } }
```

Optional keys to step through spaces (not shipped, add them to `keys.json`):

```json
{ "alt-down": "dg-spaces.next", "alt-up": "dg-spaces.prev" }
```

</details>

## Usage

- **Header:** one row: the machine switch (with a second machine: chips or a dropdown) or "Spaces" on the left; a folder-plus (new folder) and a gear (profiles, GitHub/Bitbucket) icon button on the right. Under 160px wide the sidebar shrinks to a rail with no header (number and status glyph per space).
- **Folders:** click to fold, "+" to start a space in the folder's start path, right-click for color, profile, "New space here", "Move to section", "Edit folder..." and "Delete folder".
- **Pinned:** right-click a space and pick "Pin to top": it moves to a "★ Pinned" group at the top of the list and leaves its folder. "Unpin" puts it back in its folder. The same menu has Herdr's own items (Rename, the worktree items, Close).
- **Sections:** a folder's "Move to section" lists your sections, "New section…" and "None". A section is a header over its folders, in this order: Pinned, then each section, then the folders in no section (no header), then the loose spaces. Click a section's header to fold it; right-click it for Rename…, Move up, Move down and Delete section (its folders stay, in no section). Sections fold only by hand: the Manual/Accordion fold setting applies to folders, as before. With no pins and no sections the list looks as before.
- **Active space:** a 3px accent bar marks the shown space's row and tab rows, its card has a stronger accent border and a light background, its name is brighter than the others, and the folder holding it is always open (its fold setting returns when you move to another folder).
- **Edit folder:** name, profile, "Start new spaces in" and "Collect spaces from" rules (`~`, `*`, or a folder name at any depth).
- **Drag and drop:** a space onto another space moves it; a folder onto another folder reorders it. A space joins a folder only through the folder's "+" or its rules.
- **Machines:** with two or more machines (this computer counts, so one added with `hc machine add` is enough) the header row switches the machine. With exactly two machines (Auto) there is one chip per machine ("Local" is this computer; a green dot is connected, grey is not; the full name and state show on hover; one click shows that machine); with three or more, a dropdown. Settings > Spaces > "Machine switcher" picks Auto (that rule), Chips (always chips; many scroll sideways) or Dropdown (always the dropdown). The list then shows that machine's spaces, folders and profiles only, and the other views follow it. The choice is shared as `space-folders.machine`. With no machine added there is no switch. Add a machine from "Add machine" in the sidebar footer.
- **Profiles:** click an option of the switch under the header to filter the list, right-click it to rename or delete; the gear opens Settings > Git to add one. The switch follows focus unless the shared `space-folders.follow` is `false`.
- **Rows:** a space shows its git tail (repo, branch, PR chip, ahead/behind; a click on the PR chip shows that PR in the PRs view); tabs and worktrees are listed under it. Click a tab to select its space, tab and pane. Each folder and each loose space is one card.
- **Status:** "!" blocked, a checkmark finished, a spinner working.
- **Style:** `tree` (default) or `compact`, and the machine switch `machineSwitch` (`auto` default, `chips`, `dropdown`), and the folder fold `folderFold` (`manual` default: each folder keeps its stored folded state; `accordion`: in Accordion only the active space's folder is open, and clicking another folder selects its first space; stored states are never overwritten), set from the dg-settings mod or in `~/.config/herdr-app/data/space-folders/settings.json`.
- **Where data lives:** folders, profiles, pinned spaces (`pinnedSpaces`) and sections (`sections`, plus `section` on a folder) in `~/.config/herdr-space-folders.json`, one per machine: each machine has its own profiles (without a list of its own it shows this computer's).

## Requirements

- `git` on PATH (read-only queries in each folder a space works in, also on remote machines), `sh`, and `hc`.
- Companion mods under the same names, otherwise the core list still works but PR chips, the settings button and some icons are missing: `dg-settings`, `dg-prs` (fills PR chips from GitHub/Bitbucket; `python3` is used only to delete a profile), `dg-files`, `dg-tabs`, `dg-tasks`.
- A layout with a `sidebar` block. The PR chip jump runs `dg-nav.view:prs`, so it needs [dg-nav](../dg-nav/README.md) and its `prs` view.
- No direct network access.

Derived from Herdr's spaces mod (Apache-2.0), see [NOTICE](../NOTICE).

See [RECIPE.md](RECIPE.md) for how it is built.
