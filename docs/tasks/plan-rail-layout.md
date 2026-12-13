# Plan: a Chat layout (icon bar, left panel, real agent pane) that replaces dg-dashboard

Status: draft, waiting for approval (2026-12-12).

## Goal

A third workbench layout, "Chat": icon bar (Chat, Files, Git, Tasks, Settings, server switcher), one left panel, the agent's real terminal in the centre, no right panel; Ports stays the status-bar button. After you confirm parity, dg-dashboard and every reference to it are removed.

## Approach

A mod cannot host a real pane; a layout can. So: a new layout built from existing mods, plus one new mod.

```mermaid
flowchart LR
  NAV["dg-nav icon bar<br/>+ server switcher"] -->|picks panel| SIDE["left panel: Chat (dg-herd) · Files/Git · Tasks"]
  NAV -->|selected machine| SEL[("space-folders.machine")]
  SEL --> SIDE
  SIDE -->|"row click: space + tab"| MAIN["centre: dg-herd header · tab bar · real pane"]
  HERD["dg-herd"] -->|blocked counts| NAV
```

- A third layout, not a rewrite of the left-rail one: rail and right-panel keep Spaces, Inbox, Usage, Skills.
- New mod `dg-herd` (list, header, popover), not a grown dashboard: the dashboard is a chat page, not the real pane. Its status code moves over.
- Agent tabs = the existing tab bar (already one icon and dot per agent); only its + changes.
- Server switcher in the icon bar drives the machine selection the other panels already follow.
- Files, Git, Tasks and the Ports button are reused unchanged.
- TUI or chat stays a dg-settings setting, read per new agent.
- Model as a launch flag (Claude only), shown in the tab name; prompt via Herdr's first-message option.

## Steps

- T1 dg-herd: Chat list, centre header, moved status code
- T2 dg-herd: new-agent popover
- T3 Icon bar: chat shape, server switcher
- T4 Tab bar: + opens the layout's popover
- T5 Settings: third layout option
- T6 Layout file, keys, installer, root docs
- T7 After your parity check: remove dg-dashboard

## Tests

- V1 Rows, urgency, counts, ages, lines
- V2 Moved parsers keep their cases
- V3 dg-herd loads
- V4 Byte copies identical
- V5 Launch commands right
- V6 Icon-bar model and servers
- V7 dg-nav loads
- V8 + opens the named popover
- V9 dg-tabs loads
- V10 Settings picks the Chat layout
- V11 dg-settings loads
- V12 Layout contracts hold
- V13 Scripts parse
- V14 No dashboard left
- Manual: M1-M10 in the spec (layout, panels, rows, centre, popover, chat mode, two machines, parity, removal, dotfiles)

## Risks

- Validated by build and tests only, NOT tested live.
- The Ports card keeps listing every machine, not only the selected server (accepted).
- Assumed Herdr facts, checked live: per-layout keys override global ones; `machines()` lists every machine; herdr-chat accepts a chat tab opened by another mod.
- Two setup files come from your dotfiles: mirror the edits there (M10) or the next sync undoes them.

## Open questions

- Mod name. Default: `dg-herd`.
- Context/usage line in the header. Default: no, the status bar has Usage.
- Chat-mode composer. Default: none; herdr-chat's tab is the composer.
- Models for Codex, AGY, pi. Default: agent default only.
- Four draft dashboard plans become obsolete. Default: untouched; you delete them.

# Spec

Terms: Herdr = the terminal workspace app these mods run in (`herdr-app`, CLI `herdr-app check <mod dir>` validates a mod; `hc` = its core CLI, `hc read`/`hc send` read and type into a terminal); mod = a folder `dg-x/mods/dg-x/` with `mod.json` and a GPUI `View` in `main.js` (gpui-kit / gpui-base UI libraries; `herdr` module = the host API: `agents()`, `spaces()`, `panes()`, `focused()`, `machines()`, `knownAgents()`, `run()`, `shared()`/`setShared()`, `openOverlay()`, `props()`); layout = a JSON tree of `row`/`column`/`stack`/`block` nodes in `~/.config/herdr-app/layouts/`, a block shows `content: {mod, props}` or the active tab's panes (`content.tab: "active"`); shape = dg-nav's name for which layout it runs in (`rail`, `panel`, new `chat`); space = a Herdr workspace with a folder and a machine (a "project" in the design); machine/server = a computer added with `hc machine add`, addressed by `{on: name}` and by the address prefix `vps/t7`; `space-folders.machine` = shared key holding the selected machine (`""` this computer, a name, or `null` = no filter); herdr-chat = the external chat front end (`new-chat` launcher, `chat` mod tab), on/off in `data/herdr-chat/state.json` `enabled`; byte copy = a file duplicated verbatim in another mod because mods cannot import each other, guarded by a test; `setup/` = the repo's source layouts and keys, `tools/sync-layout.sh` copies them into `dg-workbench-layout/` (the installed copies); dotfiles = `~/src/dotfiles/herdr-app`, owner of `setup/main-folders.json` and `setup/keys.json` (`tools/sync-setup.sh` copies them in); parity check = M8, your confirmation that the Chat layout replaces the dashboard; dg-herd = the new mod; `checking()` = the `herdr` module call that is true while `herdr-app check` loads a mod (timers and reads must not start then, `dg-ports/mods/dg-ports/main.js`:67); agent keys = the keys of `knownAgents()`: `claude` (Claude Code), `codex` (Codex), `agy` (Antigravity CLI, also keyed `antigravity`), `pi` (Pi), `claude-code` an alias of `claude`; the other `dg-*` names are this repo's mods (dg-nav icon bar, dg-tabs tab bar, dg-changes Files and Git, dg-prs PRs, dg-tasks, dg-ports the status-bar Ports button, dg-settings, dg-status-bar, dg-agents, dg-spaces, dg-dashboard).

## Scope

Repo `C:/Users/dougl/src/herdr-mods`, branch `feat/rail-layout` created from `main` in the main checkout before group 1 (`git switch -c feat/rail-layout`). Nothing is committed by workers.

- New: `dg-herd/mods/dg-herd/mod.json`, `dg-herd/mods/dg-herd/main.js`, `dg-herd/mods/dg-herd/list.js`, `dg-herd/mods/dg-herd/header.js`, `dg-herd/mods/dg-herd/model.js`, `dg-herd/mods/dg-herd/chat.js`, `dg-herd/mods/dg-herd/live.js`, `dg-herd/mods/dg-herd/look.js`, `dg-herd/mods/dg-herd/exec-limit.js`, `dg-herd/mods/dg-herd/new-agent.js`, `dg-herd/mods/dg-herd/launch.js`, `dg-herd/tests/model.test.mjs`, `dg-herd/tests/chat.test.mjs`, `dg-herd/tests/live.test.mjs`, `dg-herd/tests/launch.test.mjs`, `dg-herd/README.md`, `dg-herd/RECIPE.md`, `setup/main-folders-chat.json`, `dg-workbench-layout/layouts/dg-workbench-layout-chat.json`, `dg-nav/mods/dg-nav/servers.js`, `dg-nav/mods/dg-nav/icons/chat.svg`, `dg-nav/tests/servers.test.mjs`, `dg-nav/tests/layout-chat.test.mjs`.
- Changed, behaviour change: yes.
  - `dg-nav/mods/dg-nav/nav.js`:22-90 (CHAT_ITEMS, SHAPES.chat, shapeOf, itemsOf, panelOf) and `reduce`/`stateFromLayout`/`initialState` where they branch on shape; `dg-nav/mods/dg-nav/main.js`:200-256 (bottom buttons, chat badge, switcher) plus the 500 ms timer.
  - `dg-tabs/mods/dg-tabs/main.js`:350; `dg-tabs/mods/dg-tabs/pages.js` (new export `newMenuSpec`).
  - `dg-settings/mods/dg-settings/layout-pick.js`:13-26; `dg-settings/mods/dg-settings/main.js`:1118-1140 (Layout row).
  - `install.sh`:103-113 and 170 (link and unlink the third layout); `tools/sync-layout.sh`:8-10 (copy the chat layout, map its key section); `setup/keys.json` (new section `layout:main-folders-chat` after the `layout:main-folders-rail` section, lines 96-106) and its synced copy `dg-workbench-layout/keys.json`.
  - T7 (removal): deletes `dg-dashboard/README.md`, `dg-dashboard/RECIPE.md`, `dg-dashboard/preview.png`, `dg-dashboard/mods/dg-dashboard/cards.js`, `dg-dashboard/mods/dg-dashboard/chat.js`, `dg-dashboard/mods/dg-dashboard/dashboard.svg`, `dg-dashboard/mods/dg-dashboard/exec-limit.js`, `dg-dashboard/mods/dg-dashboard/live.js`, `dg-dashboard/mods/dg-dashboard/look.js`, `dg-dashboard/mods/dg-dashboard/main.js`, `dg-dashboard/mods/dg-dashboard/mod.json`, `dg-dashboard/mods/dg-dashboard/gpui-kit.d.ts`, `dg-dashboard/mods/dg-dashboard/jsconfig.json`, `dg-dashboard/tests/cards.test.mjs`, `dg-dashboard/tests/chat.test.mjs`, `dg-dashboard/tests/live.test.mjs`, `dg-nav/mods/dg-nav/icons/dashboard.svg`; edits `setup/main-folders-rail.json`:197-203 and `setup/main-folders.json`:206-212 (the `dashboard` block) and their generated copies `dg-workbench-layout/layouts/dg-workbench-layout-rail.json` and `dg-workbench-layout/layouts/dg-workbench-layout.json`, `setup/keys.json`:56, `dg-nav/mods/dg-nav/nav.js`:15,30,55, `dg-nav/mods/dg-nav/main.js`:3, `dg-settings/mods/dg-settings/style.js`:16, `dg-changes/tests/look-copies.test.js`:1,8, `tools/demo/shoot.sh`:42,60-61, `tools/slides/slides.json`:35-40 (the `dg-dashboard` entry), and the tests and docs listed in T7.
- Changed tests, behaviour change: no: `dg-changes/tests/look-copies.test.js` (T1 adds `dg-herd`; T7 drops `dg-dashboard`), `dg-nav/tests/nav.test.mjs` (T3 adds cases; T7 replaces the `dashboard` sample page by `usage`/`skills` and drops dashboard asserts), `dg-nav/tests/layout.test.mjs` (T6 expected-keys rebuild; T7 rewrites the dashboard asserts per Decision 9), `dg-tabs/tests/pages.test.mjs` (T4 adds cases), `dg-settings/tests/layout-pick.test.mjs` (T5 adds cases).
- Docs, behaviour change: no. `README.md` (mod table, What you get, a Chat layout section), `dg-workbench-layout/README.md`, `dg-workbench-layout/RECIPE.md`, and README/RECIPE of dg-nav, dg-tabs, dg-settings, dg-herd; T7 also `dg-skills/README.md`:50, `dg-tabs/README.md`:13, `dg-tasks/RECIPE.md`:69, `dg-settings/README.md`:51, `tools/demo/setup.sh`:59.
- Not touched: dg-ports (all of it: the status-bar button and hover card stay exactly as today), dg-files, dg-changes (code), dg-prs, dg-tasks (code), dg-spaces, dg-agents, dg-status-bar, dg-new-tab, dg-new-menu, `docs/mockups/`, `docs/research/`, the dotfiles repo (M10 is yours).

Prerequisites: HEAD `2d8dbf3` on `main` (`git rev-parse --short HEAD`, 2026-12-12). `git status --short` (2026-12-12): every owned path is clean; the only changes are the untracked drafts `docs/tasks/plan-dashboard-agents.md`, `plan-dashboard-answer-blocked.md`, `plan-dashboard-screen-markdown.md` (not owned). Tools: node v26.14.0 (`node --test`), bun 1.4.5 (`bun test`, for the existing bun-based tests), herdr-app 0.1.21, bash. Baseline (2026-12-12): `node --test dg-nav/tests/ dg-ports/tests/ dg-settings/tests/layout-pick.test.mjs dg-settings/tests/style.test.mjs` 106 pass 0 fail; `bun test dg-changes/tests/look-copies.test.js dg-tabs/tests/pages.test.mjs` 15 pass; `node --test dg-dashboard/tests/` 31 pass; `herdr-app check dg-nav/mods/dg-nav` and `dg-dashboard/mods/dg-dashboard` pass. Plans with passing checks but not archived that share only docs (`README.md`, a README or RECIPE) or the look-copies list, and pin nothing this plan changes: plan-browser-via-main-pc, plan-dashboard-v2, plan-gallery-marketing, plan-inbox-task-reject, plan-live-ports, plan-machine-chips, plan-machine-follow, plan-panel-style, plan-perf-resources, plan-powertools-learnings, plan-quick-open-files-tab, plan-rail-layout-defaults, plan-rail-style, plan-session-hibernate, plan-session-restore, plan-settings-rework, plan-task-alert-steps, plan-tasks-detail-look, plan-theme-choice, plan-usage-opus-and-powertools, plan-visual-polish-explorer-skills-inbox, plan-workflow-canvas. Open plans that name owned paths (below): plan-dashboard-agents, plan-dashboard-answer-blocked, plan-dashboard-chat-ui, plan-dashboard-screen-markdown, plan-rail-git-tabs, plan-git-panel-layout, plan-spaces-picker, plan-exec-limit, plan-orca-top5, plan-project-search:
- `plan-dashboard-agents`, `plan-dashboard-answer-blocked`, `plan-dashboard-chat-ui`, `plan-dashboard-screen-markdown` (drafts) own `dg-dashboard/**`, and agents/chat-ui also `README.md` and `dg-changes/tests/look-copies.test.js`: T7 deletes what they target; they are obsolete (Open question).
- `plan-rail-git-tabs` (draft) owns `dg-nav/mods/dg-nav/{nav,main}.js`, `dg-nav/tests/{nav,layout}.test.mjs`, `dg-tabs/mods/dg-tabs/{main,pages}.js`, `dg-tabs/tests/pages.test.mjs`, `setup/keys.json`, `setup/main-folders.json`, `install.sh`, `tools/sync-layout.sh`, dg-workbench-layout docs and `dg-dashboard/**`. Whichever lands second rebases.
- `plan-git-panel-layout` (approved, not implemented) owns `dg-tabs/mods/dg-tabs/main.js`, `install.sh`, `README.md`.
- `plan-spaces-picker` (draft, Gate open) owns `dg-settings/mods/dg-settings/main.js`, `setup/keys.json`, `setup/main-folders.json`, `dg-changes/tests/look-copies.test.js`, `README.md`.
- `plan-exec-limit` (draft) owns `dg-changes/tests/{look-copies,exec-limit-copies}.test.js`, `install.sh`, `README.md`.
- `plan-orca-top5` and `plan-project-search` (implemented, not archived) name `dg-tabs/mods/dg-tabs/main.js`, `dg-settings/mods/dg-settings/main.js`, `setup/keys.json`, `setup/main-folders.json`, `install.sh`, `tools/sync-layout.sh`, `dg-workbench-layout/keys.json`; they pin nothing this plan changes.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 dg-herd: Chat list, centre header, moved status logic | high | strong | Create `dg-herd/mods/dg-herd/mod.json`, Create `dg-herd/mods/dg-herd/main.js`, Create `dg-herd/mods/dg-herd/list.js`, Create `dg-herd/mods/dg-herd/header.js`, Create `dg-herd/mods/dg-herd/model.js`, Create `dg-herd/mods/dg-herd/chat.js`, Create `dg-herd/mods/dg-herd/live.js`, Create `dg-herd/mods/dg-herd/look.js`, Create `dg-herd/mods/dg-herd/exec-limit.js`, Create `dg-herd/tests/model.test.mjs`, Create `dg-herd/tests/chat.test.mjs`, Create `dg-herd/tests/live.test.mjs`, Create `dg-herd/README.md`, Create `dg-herd/RECIPE.md`, Modify `dg-changes/tests/look-copies.test.js` | - | 1 | V1, V2, V3, V4 |
| T2 dg-herd: new-agent popover | medium | mid | Create `dg-herd/mods/dg-herd/new-agent.js`, Create `dg-herd/mods/dg-herd/launch.js`, Create `dg-herd/tests/launch.test.mjs`, Modify `dg-herd/mods/dg-herd/main.js`, Modify `dg-herd/README.md`, Modify `dg-herd/RECIPE.md` | T1 | 2 | V3, V5 |
| T3 Icon bar: chat shape, server switcher | high | strong | Modify `dg-nav/mods/dg-nav/nav.js`, Modify `dg-nav/mods/dg-nav/main.js`, Create `dg-nav/mods/dg-nav/servers.js`, Create `dg-nav/mods/dg-nav/icons/chat.svg`, Create `dg-nav/tests/servers.test.mjs`, Modify `dg-nav/tests/nav.test.mjs`, Modify `dg-nav/README.md`, Modify `dg-nav/RECIPE.md` | - | 1 | V6, V7 |
| T4 Tab bar: + opens the popover named by the layout | low | cheap | Modify `dg-tabs/mods/dg-tabs/main.js`, Modify `dg-tabs/mods/dg-tabs/pages.js`, Modify `dg-tabs/tests/pages.test.mjs`, Modify `dg-tabs/RECIPE.md` | - | 1 | V8, V9 |
| T5 Settings: third layout option "Chat" | medium | cheap | Modify `dg-settings/mods/dg-settings/layout-pick.js`, Modify `dg-settings/mods/dg-settings/main.js`, Modify `dg-settings/tests/layout-pick.test.mjs`, Modify `dg-settings/README.md`, Modify `dg-settings/RECIPE.md` | - | 1 | V10, V11 |
| T6 The Chat layout file, keys, installer, root docs | medium | mid | Create `setup/main-folders-chat.json`, Create `dg-workbench-layout/layouts/dg-workbench-layout-chat.json`, Modify `setup/keys.json`, Modify `dg-workbench-layout/keys.json`, Modify `tools/sync-layout.sh`, Modify `install.sh`, Create `dg-nav/tests/layout-chat.test.mjs`, Modify `dg-nav/tests/layout.test.mjs`, Modify `dg-workbench-layout/README.md`, Modify `dg-workbench-layout/RECIPE.md`, Modify `README.md` | T1, T3, T4, T5 | 2 | V12, V13 |
| T7 After the parity check: remove dg-dashboard and its references | medium | mid | Delete `dg-dashboard/README.md`, Delete `dg-dashboard/RECIPE.md`, Delete `dg-dashboard/preview.png`, Delete `dg-dashboard/mods/dg-dashboard/cards.js`, Delete `dg-dashboard/mods/dg-dashboard/chat.js`, Delete `dg-dashboard/mods/dg-dashboard/dashboard.svg`, Delete `dg-dashboard/mods/dg-dashboard/exec-limit.js`, Delete `dg-dashboard/mods/dg-dashboard/live.js`, Delete `dg-dashboard/mods/dg-dashboard/look.js`, Delete `dg-dashboard/mods/dg-dashboard/main.js`, Delete `dg-dashboard/mods/dg-dashboard/mod.json`, Delete `dg-dashboard/tests/cards.test.mjs`, Delete `dg-dashboard/tests/chat.test.mjs`, Delete `dg-dashboard/tests/live.test.mjs`, Delete `dg-dashboard/mods/dg-dashboard/gpui-kit.d.ts`, Delete `dg-dashboard/mods/dg-dashboard/jsconfig.json`, Delete `dg-nav/mods/dg-nav/icons/dashboard.svg`, Modify `dg-nav/mods/dg-nav/nav.js`, Modify `dg-nav/mods/dg-nav/main.js`, Modify `dg-nav/tests/nav.test.mjs`, Modify `dg-nav/tests/layout.test.mjs`, Modify `dg-nav/README.md`, Modify `dg-nav/RECIPE.md`, Modify `setup/main-folders-rail.json`, Modify `setup/main-folders.json`, Modify `setup/keys.json`, Modify `dg-workbench-layout/layouts/dg-workbench-layout-rail.json`, Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`, Modify `dg-workbench-layout/keys.json`, Modify `dg-workbench-layout/README.md`, Modify `dg-workbench-layout/RECIPE.md`, Modify `dg-settings/mods/dg-settings/style.js`, Modify `dg-settings/README.md`, Modify `dg-changes/tests/look-copies.test.js`, Modify `dg-skills/README.md`, Modify `dg-tabs/README.md`, Modify `dg-tasks/RECIPE.md`, Modify `tools/demo/shoot.sh`, Modify `tools/demo/setup.sh`, Modify `tools/slides/slides.json`, Modify `README.md` | T2, T6 | 3 | V2, V4, V6, V7, V10, V11, V12, V14 |
| T8 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-rail-layout.md` | T1, T2, T3, T4, T5, T6, T7 | 4 | `python3 -I C:/Users/dougl/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-rail-layout.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: node --test dg-herd/tests/model.test.mjs
V2: node --test dg-herd/tests/chat.test.mjs dg-herd/tests/live.test.mjs
V3: herdr-app check dg-herd/mods/dg-herd
V4: bun test dg-changes/tests/look-copies.test.js dg-changes/tests/exec-limit-copies.test.js
V5: node --test dg-herd/tests/launch.test.mjs
V6: node --test dg-nav/tests/nav.test.mjs dg-nav/tests/servers.test.mjs
V7: herdr-app check dg-nav/mods/dg-nav
V8: bun test dg-tabs/tests/pages.test.mjs
V9: herdr-app check dg-tabs/mods/dg-tabs
V10: node --test dg-settings/tests/layout-pick.test.mjs dg-settings/tests/style.test.mjs
V11: herdr-app check dg-settings/mods/dg-settings
V12: node --test dg-nav/tests/layout-chat.test.mjs dg-nav/tests/layout.test.mjs
V13: bash -n install.sh && bash -n tools/sync-layout.sh
V14: test ! -e dg-dashboard && ! grep -rIl -e dg-dashboard -e 'view:dashboard' -e '"dashboard"' README.md setup dg-workbench-layout dg-nav dg-settings/mods dg-settings/README.md dg-changes/tests tools/demo/shoot.sh tools/slides/slides.json dg-skills/README.md dg-tabs/README.md dg-tasks/RECIPE.md && ! grep -n Dashboard dg-skills/README.md dg-tabs/README.md dg-settings/README.md tools/demo/setup.sh
```

## Decisions

1. **A third layout, `dg-workbench-layout-chat`** (source `setup/main-folders-chat.json`, owned by this repo like the rail file; installed copy made by `tools/sync-layout.sh`). Tree (ids are a contract, asserted by V12):
   - root `row`, same window keys as the rail layout (`toast`, `titlebar`, `traffic_lights`, `background`, `terminal_padding`, `divider`, `terminal_menu`, `floating` `new-chat-commands` and `session-restore`, copied from `setup/main-folders-rail.json`:1-23 and 252-273).
   - `rail` block 44 px (min/max 44, `window_drag`) on `dg-nav`.
   - `sidebar` column 300 px (min 220, max 480, `chrome`, resizable) holding stack `sidebar-body` (`active: "chat"`) with blocks `chat` (`dg-herd`, `props {role: "list"}`), `changes` (`dg-changes`), `prs` (`dg-prs`), `tasks` (`dg-tasks`). No `spaces`, `inbox`, `brand`, `ports` in the side bar.
   - `work` column: `herd-header` block 56 px (`dg-herd`, `props {role: "header"}`, `window_drag`), `tabs` block 42 px (`dg-tabs`, `props {newMenu: "dg-herd"}`, `window_drag`), stack `views` (`active: "terminals"`, weight 1) with the single child `terminals` (the rail's `work-body` row and `main` block, copied from `setup/main-folders-rail.json`:154-196), then `status-row` 28 px with `status` (`dg-status-bar`, weight 1) and `ports` (`dg-ports`, 56 px, no props), copied from `setup/main-folders-rail.json`:220-248. No `dashboard`, `usage`, `skills`. The Ports button and its hover card are dg-ports exactly as today: they list every machine that holds a space (`dg-ports/mods/dg-ports/main.js`:94-99), not only the selected server.
   Why: a block with `content.tab: "active"` is the only way to show a real pane (`setup/main-folders-rail.json`:165-191); Herdr block content accepts `props` (`~/.config/herdr-app/AGENTS.md`:263).
2. **dg-nav `chat` shape.** `shapeOf(tree)`: `panel` as today, else `chat` when `sidebar-body` has a child `chat`, else `rail`. `SHAPES.chat = {stack: "sidebar-body", fold: "sidebar", sides: ["chat", "files", "changes", "prs", "tasks"], pages: []}`. New `CHAT_ITEMS` (not added to `ITEMS`, so the rail and strip and their tests are unchanged): `chat` (Chat, side, key 1, `mods/dg-nav/icons/chat.svg`), then the existing `files`, `git`, `tasks` items. `itemsOf("chat") = CHAT_ITEMS`. `files` is a side id, not a block: `panelOf("files")` maps it to the `changes` block (`dg-nav/mods/dg-nav/nav.js`:90), and `groupOf` puts the side ids `changes` and `prs` under the rail item `git`, so the layout has no `files` block, as in the rail layout; `panelOf` leaves `chat` as is; `initialState("chat")` = side `chat`, open. In chat shape, page ids and `view:spaces`/`view:inbox`/`view:ports` are ignored (unknown ids are already ignored). Icon: 24x24 viewBox, `stroke="currentColor"`, stroke 1.8, round caps, the path of `g-chat` in the approved mockup `layout-v3.html` line 90 (copied into the task detail).
3. **Chat badge and server switcher in dg-nav (chat shape only).**
   - Chat badge = `chatBadge(shared("herd.blocked"), sel)`: with `sel` null the sum of all machines, else `map[sel] ?? 0`; drawn with the existing red pill.
   - The bottom of the bar in chat shape: Settings (as today), then the server button in place of Add machine: 40x40, radius 12, two letters (`PC` for this computer, else the first two letters of the machine name, upper case), a green 9 px dot when online, an `accent` count pill top-right = blocked agents on every other machine (hidden at 0).
   - Click opens a gpui `Popup` anchored above the button (as dg-ports does, `dg-ports/mods/dg-ports/main.js`:163): one row per choice (letters tile, name, `<n> waiting · <m> projects` or `offline`, a green or grey dot, the selected row marked), then a row `Add machine` (`run("mod.open", {name: "machine-add"})`).
   - Choices (`serverChoices(machines(), spaces())`, pure, `servers.js`): this computer first (`name: ""`), then each non-null name from `machines()` and each `space.machine`, unique, sorted; `online = layout !== "unavailable"` (`gpui-kit.d.ts` `machines()`).
   - Picking an online choice: `setShared("space-folders.machine", choices.length > 1 ? name : null)` and `run("space.select", {id})` for the first space on that machine in `spaces()` order, if any; an offline row does nothing.
   - Follow focus (500 ms timer, chat shape only): when there are 2+ choices and the active space's machine (`?? ""`) changed since the previous tick, set the key to it, as dg-spaces does (a machine picked with no space on it therefore stays selected until a space there is selected, so New > Other folder can use `space.new {machine: sel}`) (`dg-spaces/mods/dg-spaces/main.js`:1771). In `rail` and `panel` shapes dg-nav never writes the key (dg-spaces does), so there is one writer per layout.
   Why: `space-folders.machine` is already read by dg-agents, dg-tasks, dg-status-bar, dg-inbox, dg-prs (`dg-agents/mods/dg-agents/main.js`:402, `dg-status-bar/mods/dg-status-bar/main.js`:900, `dg-prs/mods/dg-prs/main.js`:224); Files and Git follow the active space (`dg-files/mods/dg-files/main.js`:67, `dg-changes/mods/dg-changes/main.js`:94, `dg-tasks/mods/dg-tasks/polling.js`:55), which the pick selects. `machines()` needs no program run, so dg-nav keeps "runs programs: none".
4. **dg-herd, one mod with three roles** by `props().role`: `list` (default), `header`, `new` (the popover, T2). `mod.json`: `{"place": "none", "title": "Herd", "overlay": {"kind": "popup", "width": 360, "height": 440}}`.
   - **Rows** (`projectsOf(spaces, agents, sel)`, pure): every space on the selected machine (`sel` null = all; space machine `?? ""`; agent machine from the address prefix, the rule of `dg-agents/mods/dg-agents/machine.js`:1-5). Each row: `{space, name, folder, machine, branch, agents, lead}`; agents sorted by `URGENCY = ["blocked", "done", "working", "idle"]` (from `dg-dashboard/mods/dg-dashboard/cards.js`:43) then newest `since`; `lead` = the first. Rows ordered by lead rank, then lead `since` newest first; spaces with no agent last, in `spaces()` order.
   - **Row look** (mockup `layout-v3.html`:33-39, 173-175): lead icon tile 34 px from `agent.program` (`svg(icon)` tinted when `program.tint`, else `image(icon)`, as `dg-tabs/mods/dg-tabs/main.js`:237) with an 11 px state dot (blocked `ansi1`, working `working`, done `done`, idle muted), space name, age right (`ageOf`, the rule of `dg-dashboard/mods/dg-dashboard/main.js`:40-44), one muted line (`rowLine`), a stack of 24 px icons when the row has 2+ agents, a dashed `+` shown on hover. A space with no agent shows a folder glyph and "No agent". Header: "Chat", subtitle `<machine label> · <n> agents · <m> projects`, an accent "New" button. Empty: "No projects on this server. Use New to open an agent."
   - **Row line** (`rowLine(lead, live)`): idle = `"idle"`; else the first line of `lastResponse(live.chat.messages)`, else `live.line`, else `STATE_LABEL[status]` (the rule of `dg-dashboard/mods/dg-dashboard/main.js`:360-361).
   - **Screen reads:** only each row's lead agent, with the dashboard's rule (`dg-dashboard/mods/dg-dashboard/main.js`:196-245): read when its status changed, or its `seq` changed and the last read is 10 s old; `hc read --lines 300 <address>` with `{on}` through `limited(..., {max: 2})` from the exec-limit copy; `parseChat` and `lastLine` from the moved `chat.js`/`live.js`. No new read while `shared("nav.view")?.side !== "chat"` or the side bar is collapsed (hidden blocks keep running, `dg-nav/RECIPE.md`:90).
   - **Clicks:** row = `run("space.select", {id})`, then `run("tab.select", {id: lead.tab})` when there is a lead, then `run("dg-nav.view:terminals")`. `+` = popover for that space; New = popover for the active space. Popover spec: `openOverlay({mod: "dg-herd", kind: "popup", width: 360, height: 440, props: {role: "new", space}})`.
   - **Publishes** `shared("herd.blocked")` = `blockedByMachine(agents())` (`{"": n, vps: m}`, blocked agents per machine), only when it changed (1 s timer).
   - **Header role** (mockup `layout-v3.html`:122-126, 183-189): the active tab of the focused space (`focused()`); its agent = the focused agent if in that tab, else the tab's most urgent. Draws a 42 px icon tile with state dot, the space name, muted `tab_name || program.name`, and a line `State · age · branch · PR #n · machine label` (branch from the pane, PR from `prFor(forgeOf(shared("forge.state"), machine)?.prs ?? [], branch, cwd)`, `dg-dashboard/mods/dg-dashboard/live.js`:33-39). No agent: muted "No agent in this tab". No usage line (Open question default).
   - **Moved code:** `chat.js` verbatim from dg-dashboard; `live.js` = only `lastLine`, `prFor`, `forgeOf` (those three functions only, not the rest of the dashboard file; `parseShortstat`, `taskCounts`, `usageOf`, `prRows`, `summary` stay behind and die in T7); their test files copied with only the cases of the kept functions. `look.js` and `exec-limit.js` are byte copies of `dg-changes/mods/dg-changes/` (guarded by V4; the exec-limit test finds copies by itself, look-copies needs `dg-herd` in its list).
5. **New-agent popover (T2).** Fields (mockup `layout-v3.html`:134-141, 197-202):
   - **Agent:** the installed agents of `knownAgents({on: sel || null})` with `installed && agent !== false` (the rule of `dg-new-tab/mods/dg-new-tab/model.js`:9), as a 4-column grid of icon tiles; first one selected, or the last one used (`localStorage` `herd.lastAgent`).
   - **Project:** the spaces of the selected machine (preselected `props().space`, else the active space), plus "Other folder…" which shows a path input.
   - **Model:** "Agent default" plus, for `claude` only, Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 (ids from `dg-settings/mods/dg-settings/agent-models.js`:5-6); for other agents the select is "Agent default" only.
   - **Prompt:** optional. Cancel and Open (Enter); Esc closes.
   - **Launch:** `launchSpec(input)` (pure, `launch.js`; `input = {agentKey, agent, modelId, prompt, spaceId, folder, otherFolder, sel, stateText}`: `agentKey` the raw `knownAgents()` key, normalised inside by `norm(agentKey)` (`claude-code` to `claude`, `antigravity` to `agy`, else unchanged; written `key` below), `spaceId` the space's id string (Herdr target ids must be strings, `~/.config/herdr-app/AGENTS.md`, Spaces/Tabs), `folder` that space's folder, `otherFolder` the typed path or null, `sel` the selected machine, `stateText` the raw text of `state.json` or null when missing, turned into the chat flag inside by `readChatEnabled(stateText)`) returns `[command, args]`, run with `run()`, then `closeOverlay(props().overlay)`. Chat mode = `readChatEnabled(stateText)` (true when `enabled` is true, and also when the text is null, is not JSON, or has no boolean `enabled`; false only for `enabled: false`; dg-settings defaults to enabled, `dg-settings/mods/dg-settings/main.js`:681) (read at open from `${appHome()}/data/herdr-chat/state.json`, `dg-settings/mods/dg-settings/main.js`:135-136, 684-688) and the machine is this computer and `key` (from `norm`, the `ALIAS` of `dg-new-tab/mods/dg-new-tab/model.js`:20-21, copied into `launch.js`) is `claude`, `codex` or `agy` (herdr-chat's providers, `~/.config/herdr-app/mods/new-chat/main.js`:50-54) and the project is an existing space.
     - Chat: `["tab.new", {name: key, space: spaceId, mod: "chat", props: {chat: "c-" + 8 hex chars, provider: key, cwd: folder}}]` (the launcher's own call, `new-chat/main.js`:74-75). Model and prompt are greyed out with "Chat mode: set these in the chat".
     - TUI, existing space: `["tab.new", {name, space: spaceId, argv: [...agent.run, ...modelArgs], task?: prompt}]`.
     - TUI, other folder: `["space.new", {folder: otherFolder, machine: sel || "", argv, task?: prompt}]` (`task` = Herdr's first message, `~/.config/herdr-app/AGENTS.md`:776-787).
     - `modelArgs` = `["--model", id]` for claude with a non-default model, else `[]`; `name` = `agent.name`, or `` `${agent.name} · ${modelLabel}` `` when a model is picked, so the tab bar and the centre header show the model with no stored state (`run()` returns null, so the new tab's id is unknown).
6. **dg-tabs + button (T4):** `newMenuSpec(props())` (pure, `pages.js`): `newMenu === "dg-herd"` gives `{mod: "dg-herd", kind: "popup", width: 360, height: 440, props: {role: "new"}}`; anything else gives today's `{mod: "dg-new-menu", kind: "popup", width: 250, height: 512}` (`dg-tabs/mods/dg-tabs/main.js`:350).
7. **dg-settings (T5):** `layoutShape(tree)`: `panel`, else `chat` when a node `chat` and a node `rail` exist, else `rail`, else null; `layoutTarget(name, "chat")` = base + `-chat` (base strips `-rail`, `-panel`, `-chat`). The Style > Layout segmented control gets a third option `{value: "chat", label: "Chat"}` and its description adds "Chat: an icon bar, your agents by project, the agent's terminal in the centre."
8. **Keys (T6):** a section `"layout:main-folders-chat"` in `setup/keys.json` with four bindings: `ctrl-space 1` `dg-nav.view:chat`, `ctrl-tab` / `ctrl-shift-tab` `dg-tabs.next` / `dg-tabs.prev`, `ctrl-p` `dg-tabs.quickopen`. `tools/sync-layout.sh` copies the chat layout and maps the section to `layout:dg-workbench-layout-chat`. `install.sh` links and unlinks `dg-workbench-layout-chat` with the other two.
9. **Removal after parity (T7).** The session stops after group 2, reports M1-M7, and starts T7 only when you confirm M8 in chat. T7 deletes `dg-dashboard/`, removes the `dashboard` page from dg-nav (`ITEMS`, `SHAPES.panel.pages` becomes `["usage"]`, its icon, its comment), from both layouts and `setup/keys.json` (`ctrl-space 6` removed, 7 and 8 keep their keys), from dg-settings `NAV_ITEMS` (`dg-settings/mods/dg-settings/style.js`:10-19, the entry at line 16), from the look-copies list, the demo and slides tools, and from every README/RECIPE named in Scope. dg-nav tests that used `dashboard` as a sample page use `usage` and `skills` instead; `layout.test.mjs` expects `views` = `terminals`, `usage`, `skills` (rail) and `terminals`, `usage` (panel).

## Alternatives considered

- **Evolve dg-dashboard into the layout:** rejected. It is a page view with its own chat thread (`dg-dashboard/mods/dg-dashboard/main.js`:1-11); a mod cannot host a terminal, and the design wants the real pane.
- **Rewrite the left-rail layout in place:** rejected. It removes Spaces, Inbox, Usage and Skills from a layout people use; a third file costs one shape in dg-nav and one option in Settings.
- **A monolithic mod drawing its own activity bar, panels and tabs:** rejected. It would reimplement dg-nav, dg-tabs and the panels, and still could not show a real pane.
- **New agent tabs drawn by dg-herd:** rejected. dg-tabs already draws one tab per terminal tab with the agent icon and state dot (`dg-tabs/mods/dg-tabs/main.js`:216-240).
- **Store the model per tab id:** rejected. `run("tab.new")` returns null (`~/.config/herdr-app/herdr.d.ts`:102), so it needs matching new agents to launches; the tab name carries it instead.
- **Prompt as a positional CLI argument:** rejected. `tab.new {task}` is Herdr's first message for every agent.
- **Ports as a left-panel tab (a panel mode in dg-ports, filtered by server):** rejected by the person; dg-ports stays the status-bar button with its hover card, unchanged.
- **Server switcher in dg-herd or a new mod:** rejected. The design puts it at the bottom of the icon bar, which is dg-nav, and `machines()` needs no program run.
- **Port the dashboard's per-agent screen reads for every agent:** rejected. A row shows only its lead agent's line, so reading only leads makes one `hc read` per space instead of one per agent.
- **Extend dg-new-tab or dg-new-menu with project, model and prompt:** rejected. dg-new-tab opens a tab in the focused terminal's folder (`dg-new-tab/mods/dg-new-tab/main.js`:1-2) and dg-new-menu is the 250 px terminal menu; the Chat popover needs a project picker on the selected machine, a model, a prompt and a chat-mode branch, and the rail and panel layouts keep both launchers unchanged (Not touched). The popover reuses their agent filter (`knownAgents`, `installed && agent !== false`), not a new rule.

## Non-goals

- Hiding Chat through Settings > Style > Rail and strip (it is not in `NAV_ITEMS`).
- Filtering the status-bar Ports card by the selected server: dg-ports is not touched and keeps scanning this computer and every machine holding a space (`dg-ports/mods/dg-ports/main.js`:94-99).
- A composer or chat thread in dg-herd; diff counts; the dashboard's summary (tasks, PRs, inbox, usage) and unread counts.
- Model flags for Codex, AGY and pi; chat mode on another machine (herdr-chat runs chats on this computer only, `new-chat/main.js`:70-73).
- `preview.png` for dg-herd and the Chat layout (taken later with `tools/demo/shoot.sh`).
- `docs/mockups/` and `docs/research/` keep their dashboard mentions (history).
- The dotfiles repo (M10 is yours).

## Risks

- Accepted limit: in the Chat layout the status-bar Ports card lists the ports of every machine, not only the selected server (Decision 1; dg-ports unchanged).
- [UNVERIFIED] A `layout:<name>` key section overrides the same key in `global` (the rail section overrides `alt-up` this way, `setup/keys.json`:96-106; checked live by M2).
- [UNVERIFIED] `machines()` lists every added machine, including one that never connected (checked live by M7; dg-spaces also reads `hc machine ls --json`, `dg-spaces/mods/dg-spaces/main.js`:526).
- [ACK] `claude --model <id>` is Claude Code's model flag; tested live by M5.
- [UNVERIFIED] dg-spaces, the other writer of `space-folders.machine`, is not loaded when the Chat layout runs (V12 asserts the layout's exact mod set, without `dg-spaces`; M7 checks live that the key follows the focused space and does not flicker).
- [UNVERIFIED] herdr-chat accepts `tab.new {mod: "chat", props}` from another mod as from its own launcher (checked live by M6).
- Removing `ctrl-space 6` and the dashboard block from `setup/` is undone by the next `tools/sync-setup.sh` unless the dotfiles copies are edited too (M10).

## Rollback

Before T7: `git switch main && git branch -D feat/rail-layout` (nothing is committed by workers), then switch Herdr back to `dg-workbench-layout`. After T7 (the session commits it at close): `git revert` the removal commit, or restore `dg-dashboard/` with `git checkout main -- dg-dashboard` and re-run `./install.sh dg-dashboard`.

## Context

- `dg-workbench-layout/RECIPE.md`:3-30: the rail layout's nodes and how dg-nav drives the stacks.
- `setup/main-folders-rail.json`:24-130 (rail and side bar), 131-250 (work column, `main` block with `content.tab: "active"`, `status-row` with `status` and `ports` at 220-248), 252-273 (menu, floats).
- `dg-nav/RECIPE.md`:25-59: state, actions, layout commands, shapes; `dg-nav/mods/dg-nav/nav.js`:24-90 (`ITEMS`, `SIDE_IDS`, `SHAPES`, `shapeOf`, `itemsOf`, `panelOf`); `dg-nav/mods/dg-nav/main.js`:219-221 and 252-254 (Settings and Add machine buttons).
- `dg-dashboard/mods/dg-dashboard/main.js`:27 (limited `hc read`), 36-44 (`onOf`, `span`), 190-245 (where, poll, readScreen), 360-361 (row line), 402-410 (PR and branch); `cards.js`:43-44 (URGENCY, STATE_LABEL), 139-150 (`groupProjects` by space); `live.js`:10-39; `chat.js`:20-79.
- `dg-agents/mods/dg-agents/machine.js`:1-5 (machine of an address, filter); `dg-spaces/mods/dg-spaces/main.js`:83, 743, 1771 (the key's writer).
- `dg-tabs/mods/dg-tabs/main.js`:216-240 (tab icon and dot), 277-279 (tab click), 350 (+ button).
- `dg-ports/mods/dg-ports/main.js`:67 (`checking()`), 94-99 (scans every machine holding a space), 163 (Popup anchored to a button; reference only, dg-ports is not touched).
- `dg-new-tab/mods/dg-new-tab/model.js`:9-15 and `dg-new-tab/RECIPE.md`:38 (`knownAgents` fields, `tab.new`).
- `dg-settings/mods/dg-settings/main.js`:135-136, 681 (chat default enabled), 684-723 (herdr-chat state and ctrl-t), 1118-1140 (Layout row); `layout-pick.js`:13-26; `agent-models.js`:5-6; `style.js`:10-19.
- `~/.config/herdr-app/mods/new-chat/main.js`:50-78 (chat providers and `tab.new {mod: "chat"}`); `~/.config/herdr-app/AGENTS.md`:263 (block props), 776-799 (`space.new`, `tab.new {task}`); `gpui-kit.d.ts` (`dg-agents/mods/dg-agents/gpui-kit.d.ts`:22518 `machines()`, 22541-22571 `AgentInfo` with `program`, `since`, `seq`, `tab`, `tab_name`), 22806-22839 (`OverlaySpec` with `props`).
- `tools/sync-layout.sh`:1-11; `install.sh`:98-127, 169-175.
- Mockup (approved): `C:/Users/dougl/AppData/Local/Temp/claude/s/026396227193/scratchpad/layout-v3.html` (lines cited above); earlier look: `C:/Users/dougl/AppData/Local/Temp/claude/s/210073243717/scratchpad/dashboard-agents-mockup.html`. Both are in a temp folder: workers read them only for look, never copy them into the repo.

## Task detail

### T1 dg-herd: Chat list, centre header, moved status logic
- `mod.json` as Decision 4. `main.js`: default export `Herd extends View`; `init` reads `props()?.role` and builds a `List` (list.js) or `Header` (header.js) controller, the pattern of `new-chat/main.js`:323-326; render delegates. Leave a `role === "new"` branch that renders nothing (T2 fills it). Skip timers and reads when `checking()`.
- `model.js` (pure, no `herdr` import): `URGENCY`, `STATE_LABEL`, `agentMachine`, `projectsOf`, `blockedByMachine`, `ageOf(since, now)`, `rowLine(lead, live)`, `machineLabel(name)` (`""`/null = "This PC", else the name), `headerOf({agent, space, pane, pr, now})` returning `{icon, tint, status, title, subtitle, meta[]}`.
- `list.js`, `header.js`: Decision 4; a 1 s `cx.timer.every(1000)` for list (blocked map, reads) and header (age).
- Copies: `chat.js` verbatim, `live.js` reduced (Decision 4), `look.js` and `exec-limit.js` byte copies from `dg-changes/mods/dg-changes/`; add `"dg-herd"` to the list in `dg-changes/tests/look-copies.test.js`:8 and to its line-1 comment.
- README.md (what you see, in the house style of other mod READMEs) and RECIPE.md (What you see, How it behaves, Built from, Watch out: `hc read` per lead agent, shared keys read `space-folders.machine`, `nav.view`, `forge.state`; written `herd.blocked`).

### T2 dg-herd: new-agent popover
- `launch.js` (pure): `ALIAS`, `norm(key)` (alias normaliser), `readChatEnabled(text)` (state.json text to the chat flag; null, unreadable or no boolean `enabled` = true), `MODELS`, `modelArgs(key, id)`, `chatMode({enabled, machine, key, isSpace})`, `chatId(rand)`, `launchSpec(input)` (takes the raw `agentKey` and `stateText` and calls `norm` and `readChatEnabled` itself) per Decision 5. `new-agent.js`: the `New` controller (form, `knownAgents`, reads state.json once at open, `run`, `closeOverlay`). `main.js`: the `new` role builds it. Docs: a Popover section in README and RECIPE.

### T3 Icon bar: chat shape, server switcher
- `nav.js`: Decision 2 plus `chatBadge`. `servers.js` (pure): `serverChoices`, `lettersOf`, `pendingOf(map, name)`, `othersPending(map, sel)`, `pickValue(choices, name)` (null when offline or unknown; the key value per Decision 3), `followFocus(choices, prevMachine, activeMachine)` (returns the new key value when `activeMachine !== prevMachine` and there are 2+ choices, else `undefined`).
- `main.js`: in chat shape draw `visibleItems("chat", hidden)`, the chat badge, Settings, the server button and popup (Decision 3), and the follow-focus step in the 500 ms timer; rail and panel drawing unchanged.
- Icon (Decision 2): `chat.svg` path `M4 5h16v11H9l-5 4z` (stroke-linejoin round).
- Docs: a "Third shape: chat" section in README and RECIPE.

### T4 Tab bar
- Decision 6: add `newMenuSpec` to `pages.js`, call it at `main.js`:350 with `props()`. RECIPE: one line on the `newMenu` prop.

### T5 Settings
- Decision 7. Docs: the Layout line in README:51 and RECIPE.

### T6 The Chat layout file, keys, installer, root docs
- Write `setup/main-folders-chat.json` per Decision 1, then run `bash tools/sync-layout.sh` after editing it to add the chat copy and key mapping (Decision 8), so `dg-workbench-layout/layouts/dg-workbench-layout-chat.json` and `dg-workbench-layout/keys.json` are generated, not hand-written.
- `install.sh`: add `dg-workbench-layout-chat` to the link loop (103), its echo line, and the unlink loop (170); also update the header comment line 7 (the `--setup` text) to name the third layout, `dg-workbench-layout-chat` (the Chat layout).
- `dg-nav/tests/layout.test.mjs`:146: add a third `.replace(/"layout:main-folders-chat"/g, '"layout:dg-workbench-layout-chat"')` to the expected-keys rebuild so the gallery-keys assertion (line 147) passes with the new section.
- `dg-nav/tests/layout-chat.test.mjs` (node:test, JSON only; it must not contain the words `dashboard` or `dg-dashboard`, which V14 greps for): root children `rail`, `sidebar`, `work`; the ids, mods, props and sizes of Decision 1; the exact child id lists of `sidebar-body` (`chat`, `changes`, `prs`, `tasks`), `views` (`terminals`) and `status-row` (`status`, `ports`); the exact set of `content.mod` values in the tree and `floating` (`dg-nav`, `dg-herd`, `dg-changes`, `dg-prs`, `dg-tasks`, `dg-tabs`, `pane`, `dg-status-bar`, `dg-ports`, `new-chat`, `dg-session-restore`); `shapeOf` from `dg-nav/mods/dg-nav/nav.js` gives `chat`; `layoutShape` from `dg-settings/mods/dg-settings/layout-pick.js` gives `chat`; the gallery copy equals the setup file; the keys section exists in both keys files with the four bindings of Decision 8.
- Docs: README.md (What you get: three layouts; a "Chat layout" section; a `dg-herd` row in the mod table), dg-workbench-layout README and RECIPE (the third layout, its nodes, `dg-herd` in the mod list).

### T7 Remove dg-dashboard (after M8)
- Starts only after the person confirms M8 in chat. Decision 9, every file in its owns. Edit `setup/` first, then `bash tools/sync-layout.sh` regenerates the two layout copies and `dg-workbench-layout/keys.json`. Remove the `dg-dashboard` row and the Dashboard section (README.md:29, 74-78) and the Dashboard mentions in README.md:7 and :48. Keep `docs/` untouched. The two git-ignored generated files `gpui-kit.d.ts` and `jsconfig.json` of `dg-dashboard/mods/dg-dashboard/` are deleted too, then remove the empty folder (`rm -r dg-dashboard`) so V14's `test ! -e dg-dashboard` holds. Remove every `Dashboard` mention V14's last grep finds in `dg-skills/README.md`, `dg-tabs/README.md`, `dg-settings/README.md` and `tools/demo/setup.sh`.

## Tests

- T1: `model.test.mjs` (node:test): rows for two spaces with blocked/working/idle agents ordered blocked first; a space with no agent last; `sel` `"vps"` keeps only `vps/` agents and spaces; `blockedByMachine` counts per prefix; `ageOf` now/minutes/hours/days and a null `since`; `rowLine` idle, chat text, screen line, label fallback; `headerOf` with and without a PR. `chat.test.mjs`, `live.test.mjs`: the dashboard's cases for `parseChat`, `lastResponse`, `chatItems`, `lastLine`, `prFor`, `forgeOf`. V4 with `dg-herd` listed.
- T2: `launch.test.mjs`: `norm` maps `claude-code` and `antigravity` and leaves `codex`; `readChatEnabled` gives true for null, `"{"`, `{}` and `{"enabled": true}`, false for `{"enabled": false}`; through `launchSpec`: TUI with prompt and default model (no `--model`, `task` set); claude with Opus (argv ends `--model claude-opus-5-5`, name has `· Opus 5.5`); chat mode on (props `chat` matches `/^c-[0-9a-f]{8}$/`, no argv); chat off on a remote machine; `stateText` null counts as chat on; `agentKey` `claude-code` and `antigravity` act as `claude` and `agy`; other folder gives `space.new` with `folder` = the typed `otherFolder` and `machine`; codex with a model id gives no flag; empty prompt gives no `task`.
- T3: `servers.test.mjs`: choices order and dedupe, offline from `unavailable`, letters, pending and others-pending, `pickValue` offline null and single-choice null, follow focus (an unchanged active machine returns `undefined`, so a picked machine with no space stays selected). `nav.test.mjs` new cases: `shapeOf` gives `chat` for a tree with `sidebar-body > chat`; `itemsOf("chat")` ids `chat, files, git, tasks`; `view:files` selects `changes` in `sidebar-body`; `view:usage` and `view:ports` in chat shape change nothing (no `dashboard` literal in the new cases); `chatBadge` null and named `sel`. Existing cases unchanged.
- T4: in `pages.test.mjs`: `newMenuSpec({newMenu: "dg-herd"})` and `newMenuSpec(undefined)`.
- T5: in `layout-pick.test.mjs`: a tree with `rail` and `chat` gives `chat`; `layoutTarget("dg-workbench-layout-rail", "chat")` and `layoutTarget("dg-workbench-layout-chat", "panel")`.
- T6: `layout-chat.test.mjs` as in Task detail; V12 also re-runs `layout.test.mjs`; V13 parses the shell scripts.
- T7: V14 plus the suites it edits (V2, V4, V6, V7, V10, V11, V12).

## Manual steps

Validated by build and tests only, NOT tested live. For the person:
- M1: `./install.sh dg-herd --setup` (links the third layout), restart Herdr, `herdr-app check dg-herd/mods/dg-herd`, then Settings > Style > Layout > Chat; `herdr-app status` shows no layout error.
- M2: the icon bar shows Chat, Files, Git, Tasks, then Settings and the server button; each icon swaps the left panel, clicking the current one folds it; `ctrl-space 1` opens Chat; the Ports button sits at the right of the status bar and its hover card works as in the rail layout.
- M3: Chat lists one row per space with the lead agent's icon and dot, its last line, age and a mini-icon stack; the red number on Chat equals the blocked agents.
- M4: clicking a row shows that agent's real terminal in the centre; the header shows icon, project, agent/model, state, age, branch and PR; the tab bar shows one tab per agent and its + opens the popover.
- M5: New > Claude > a project > Opus 5.5 > a prompt > Open: a tab "Claude Code · Opus 5.5" starts with that model and the prompt as first message; AGY and pi start with "Agent default".
- M6: with Herdr Chat on in dg-settings, a new Claude agent opens as a chat tab; with it off, as a terminal.
- M7: with a second machine: the switcher lists both with online/offline and waiting counts; an offline one cannot be picked; picking the remote shows only its projects, files, Git and tasks, and its agents in the popover; the button's badge counts blocked agents on the other machine; focusing a terminal in a space on the other machine (`alt-down`, or a tab click) switches the server button to that machine within a second and it stays there (no flip back and forth); the Ports card still lists every machine (accepted limit).
- M8 (parity, gates T7): you confirm in chat that the Chat layout covers what you used the dashboard for.
- M9 (after T7): `./install.sh --uninstall dg-dashboard` before or right after pulling; the right-panel and rail layouts load with no missing mod; `ctrl-space 6` does nothing; `./install.sh --check` reports no dead link.
- M10: mirror into `~/src/dotfiles/herdr-app`: the `layout:main-folders-chat` key section (T6), and after T7 the removal of `ctrl-space 6` from `keys.json` and of the `dashboard` block from `layouts/main-folders.json`.

## Todo

- [ ] T1 dg-herd list, header and moved code (V1, V2, V3, V4)
- [ ] T2 new-agent popover (V3, V5)
- [ ] T3 dg-nav chat shape and server switcher (V6, V7)
- [ ] T4 dg-tabs + button (V8, V9)
- [ ] T5 dg-settings Chat option (V10, V11)
- [ ] T6 Chat layout, keys, installer, docs (V12, V13)
- [ ] T7 dg-dashboard removed (V2, V4, V6, V7, V10, V11, V12, V14)
- [ ] M1-M7 live checks of the Chat layout
- [ ] M8 parity confirmed by the person
- [ ] M9-M10 removal and dotfiles checked live

## As built

## Baseline
```text
2d8dbf30fba88798f109050f07145c25f101826a
?? docs/tasks/plan-dashboard-agents.md
?? docs/tasks/plan-dashboard-answer-blocked.md
?? docs/tasks/plan-dashboard-screen-markdown.md
?? docs/tasks/plan-rail-layout.md
```
