# Plan: dg-ports, the live ports of your spaces in the status bar

Status: checks pass (V1, V2, V3, V4, V5, owns) on 2026-12-12; validated by checks only, NOT tested live.

## Goal

A new mod, `dg-ports`, shows a plug button with a port count at the status bar's right end; its popup lists listening ports by space, with Open and Stop. A Settings page turns it off and sets the interval.

## Approach

VladTemp27's `live-ports` (Apache-2.0), rebuilt with our conventions.

```mermaid
flowchart LR
  S[Settings, Ports page] -->|settings file and shared value| B[dg-ports button in the status row]
  B -->|scan every N s: lsof, else ss| B
  B -->|shared list of ports| P[dg-ports popup]
  P -->|Open, Stop| OS[(browser, kill)]
```

- Own block at the right end of the status row, in both layouts. Alternative, a pill inside `dg-status-bar`: a fork of Herdr's mod, and the feature split over two mods.
- Off: no scan, no button, popup closed; the fixed-width block stays as empty bar.
- The popup uses the shared look helpers, so the Look choice restyles it; the button copies the status bar's style.
- Settings follow the Sessions page: a JSON file per mod, plus a shared value so changes apply at once.
- Ports map to spaces like upstream, by folder in a space's git checkout; the rest go under "Other processes".

## Steps

- T1 The dg-ports mod: scanner, button, popup, tests, docs, credits
- T2 Ports page in Settings with the on/off switch and interval
- T3 Add the ports block to both layouts and update their test

## Tests

- V1 The scanner parses lsof and ss output, maps ports to spaces, falls back to ss; the look copy is identical; the mod check passes.
- V2 The Ports page exists with the switch and interval, saves the file and shared value; all Settings tests and the mod check pass.
- V3 Both layouts hold the ports block beside the status bar, gallery copies match, the layout tests pass.
- V4 The docs, the repo table and the credits name the new mod.
- V5 Every test in the repo and the checks of the three touched mods pass.
- Manual: install, switch to our layout, start a server in a space: the count goes up, the popup lists it.
- Manual: Open launches the browser; Stop ends the server and the row goes away.
- Manual: Settings > Ports off: button empties, scanning stops. Switch Look: the popup restyles.

## Risks

- After `git pull`, our layouts name `dg-ports`; Herdr refuses a layout naming a mod that is not installed, so `./install.sh` must run once more.
- When off, a 56 px empty strip of bar stays at the right end.
- Your dotfiles layout is outside this repo: add the block yourself.

## Open questions

- Should Stop ask for confirmation? Default: no, like upstream (it sends a plain stop signal, not a forced kill).
- Add a "Copy URL" action and a key to open the popup? Default: no, a follow-up.
- Default state on a fresh install? Default: on.
- E1: Keep scanning the other machines (`machines()`) like upstream, or only this computer? Default: keep them, list their ports with no Open button; Windows/WSL is dropped either way (M2).

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*`; `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; upstream live-ports = `https://github.com/VladTemp27/herdr-mods/tree/main/live-ports` at commit `df13c8791d92eaf22b1601708a7664e7390bb30b` (2026-11-09), Apache-2.0; look.js = the shared UI helpers, source `dg-changes/mods/dg-changes/look.js`, byte copies in several mods (listed in `dg-changes/tests/look-copies.test.js`); Look = the Workbench/Herdr preset row of the Style page (`THEMES` in `dg-settings/mods/dg-settings/style.js:37-40`), which writes the shared `style.settings` that look.js reads; Settings = the `dg-settings` dialog, sections in `SECTIONS`; `writeJsonGuarded` = dg-settings' safe JSON writer (`main.js:54`); setup layouts = `setup/main-folders.json` (layout B, right panel) and `setup/main-folders-rail.json` (rail layout), the sources that `tools/sync-layout.sh` copies to `dg-workbench-layout/layouts/`; status row = the new 28 px row node holding the `dg-status-bar` block and the `ports` block; `ports.live` / `ports.settings` = the two new shared Herdr values (Decision 4); space = a Herdr workspace (`spaces()`); `exec(cmd, args, { cwd, on })` = Herdr's command runner, `on` = machine name or null for this computer; plan stems = files `docs/tasks/<stem>.md`. cx = the context object Herdr passes to a block's render and to event handlers (`cx.timer.every`, `cx.open_url`, `cx.spawn`, `cx.notify`; handlers take `(_e, cx)`); gpui-kit = Herdr's UI module (`import { div, svg, h_flex } from "gpui-kit"`, types in the gitignored `gpui-kit.d.ts`); the portsTab helpers (`this.page`, `this.group`, `this.row`, `this.toggle`) are methods of the dg-settings class and `segmented`, `div`, `fs` are already imported in `dg-settings/mods/dg-settings/main.js` for `sessionsTab`/`updateSessions` (T2 adds an import only if one is missing).

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `main` (as requested; commit only when the person asks). Changed ranges at `cb7f041`:

- New folder `dg-ports/`; behaviour change: yes (new mod). Files: `dg-ports/mods/dg-ports/mod.json`, `dg-ports/mods/dg-ports/main.js`, `dg-ports/mods/dg-ports/scan.js`, `dg-ports/mods/dg-ports/settings.js`, `dg-ports/mods/dg-ports/look.js`, `dg-ports/mods/dg-ports/plug.svg`, `dg-ports/mods/dg-ports/external.svg`, `dg-ports/mods/dg-ports/stop.svg`, `dg-ports/tests/scan.test.mjs`, `dg-ports/tests/settings.test.mjs`, `dg-ports/tests/look-copy.test.mjs`, `dg-ports/README.md`, `dg-ports/RECIPE.md`.
- `README.md`: one table row after the `dg-status-bar` row (`README.md:31`); behaviour change: no.
- `NOTICE`: one paragraph appended after the last line (`NOTICE:41`); behaviour change: no.
- `dg-settings/mods/dg-settings/main.js:31-41` (`SECTIONS`: one entry after `usage`), `:101-110` (`openSection`: one loader line), after `:499` (new Ports methods after `sessionsTab`), `:1219-1221` (render chain: one branch before `sessionsTab`); behaviour change: yes.
- `dg-settings/README.md:5`, `:38`, `:42`, `:46`; `dg-settings/RECIPE.md:3`, `:11`, `:15`, `:27`, `:29`; behaviour change: no.
- `setup/main-folders.json:279-288` and `setup/main-folders-rail.json:220-229` (the `status` block becomes the status row); generated `dg-workbench-layout/layouts/dg-workbench-layout.json` and `dg-workbench-layout-rail.json` (by `tools/sync-layout.sh`); behaviour change: yes.
- `dg-nav/tests/layout.test.mjs:77-82`, `:164-165`, `:202`; behaviour change: no (test follows the layout).
- `dg-workbench-layout/RECIPE.md:20`, `:37`, `:38`; `dg-workbench-layout/README.md:47`; behaviour change: no.
- Not touched: `dg-status-bar`, look.js and its copies, `install.sh` (it finds every `*/mods/*/mod.json`, `install.sh:45-46`), `forks.json` (forks of Herdr's own mods only), the person's dotfiles layout.

Prerequisites: HEAD `cb7f041` (`git rev-parse --short HEAD`, 2026-12-12). `git status --short` (2026-12-12): `README.md` is modified (uncommitted, another job: the `dg-dashboard` row at `:29` and the Dashboard tour text, plan-dashboard-chat-ui); every other owned path is clean and `dg-ports/` does not exist. T1 must add its row and leave the other job's lines as they are. Tools on PATH: `bun` 1.3.11, `herdr-app`, `rg`, `jq`, `python3`, `gh` (only for T1's port of the upstream files). Baseline (2026-12-12): `bun test */tests/` 782 pass, 0 fail; `herdr-app check` passes for dg-settings, dg-nav, dg-status-bar. Open plans that name owned paths (their own check numbers written as "check n"): (1) plan-rail-layout-defaults check 2 pins `git show d5178d9:setup/main-folders.json | cmp -s - setup/main-folders-rail.json` (passes today); T3 changes the rail file, so that pin will fail. That plan is implemented (its Status line) and only waits on live checks; accepted. (2) plan-rail-git-tabs check 1 and dg-nav's own test pin that setup layouts equal the gallery copies: kept by running `tools/sync-layout.sh`. (3) plan-settings-rework check 3, plan-rail-style check 2, plan-theme-choice check 2 pin the forbidden method-name regex `^  (async )?(look|keyboard|machines|...|change|save)\(` and `! rg -q '...layout\.switch|app\.theme'` on dg-settings `main.js`; the new methods are `portsSettingsFile`, `loadPortsSettings`, `updatePorts`, `portsTab`, none of them listed, and this plan adds neither string. (4) plan-settings-rework check 4 and plan-session-hibernate check 6 pin the existing section ids (`id: "files"`, `"usage"`, `"sessions"`, ...): kept. (5) plan-machine-chips, plan-machine-follow, plan-panel-style, plan-project-search, plan-perf-resources, plan-rail-style, plan-theme-choice pin other strings of dg-settings `main.js`, `dg-settings/README.md` and `dg-settings/RECIPE.md`, and plan-session-hibernate of `dg-settings/RECIPE.md`: T2 only inserts text, all kept. (6) plan-git-diff, plan-orca-top5, plan-powertools-learnings, plan-unify-files-changes name `NOTICE`: T1 only appends. (7) plan-usage-opus-and-powertools check 4 runs `install.sh --check` on a temp home: a new mod folder is installed by the same glob. (8) plan-browser-via-main-pc, plan-machine-follow, plan-powertools-learnings, plan-project-search, plan-quick-open-files-tab, plan-rail-git-tabs, plan-rail-layout-defaults, plan-settings-rework, plan-usage-opus-and-powertools plan-dashboard-chat-ui and plan-gallery-marketing name `README.md` (tour text, rail and key names, the dg-dashboard row): T1 adds one table row only, all kept. (9) plan-session-restore names `dg-workbench-layout/RECIPE.md` and the setup layouts (the floating `session-restore` block): untouched by T3.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 The dg-ports mod: scan.js, settings.js, main.js (button, popup), look.js copy, icons, tests, README, RECIPE, repo table row, NOTICE | high | mid | Create `dg-ports/mods/dg-ports/mod.json`; Create `dg-ports/mods/dg-ports/main.js`; Create `dg-ports/mods/dg-ports/scan.js`; Create `dg-ports/mods/dg-ports/settings.js`; Create `dg-ports/mods/dg-ports/look.js`; Create `dg-ports/mods/dg-ports/plug.svg`; Create `dg-ports/mods/dg-ports/external.svg`; Create `dg-ports/mods/dg-ports/stop.svg`; Create `dg-ports/tests/scan.test.mjs`; Create `dg-ports/tests/settings.test.mjs`; Create `dg-ports/tests/look-copy.test.mjs`; Create `dg-ports/README.md`; Create `dg-ports/RECIPE.md`; Modify `README.md`; Modify `NOTICE` | - | 1 | V1, V4 |
| T2 Ports page in Settings: section, toggle, interval, file and shared value, docs | low | mid | Modify `dg-settings/mods/dg-settings/main.js`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | - | 1 | V2 |
| T3 Status row with the ports block in both setup layouts, sync, layout test, layout docs, full regression | low | mid | Modify `setup/main-folders.json`; Modify `setup/main-folders-rail.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout.json`; Modify `dg-workbench-layout/layouts/dg-workbench-layout-rail.json`; Modify `dg-nav/tests/layout.test.mjs`; Modify `dg-workbench-layout/RECIPE.md`; Modify `dg-workbench-layout/README.md` | T1, T2 | 2 | V3, V5 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-live-ports.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-live-ports.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

## Checks

```verify
V1: bun test dg-ports/tests/scan.test.mjs dg-ports/tests/settings.test.mjs dg-ports/tests/look-copy.test.mjs && cmp -s dg-changes/mods/dg-changes/look.js dg-ports/mods/dg-ports/look.js && herdr-app check dg-ports/mods/dg-ports 2>&1 | grep -q 'check passed' && D=dg-ports/mods/dg-ports && M=$D/main.js && test "$(jq -r '.place + " " + .title + " " + .overlay.kind' $D/mod.json)" = "none Ports popup" && test -f $D/plug.svg && test -f $D/external.svg && test -f $D/stop.svg && rg -qF 'from "./look.js"' $M && rg -qF 'from "./scan.js"' $M && rg -qF 'from "./settings.js"' $M && rg -qF 'setShared("ports.live"' $M && rg -qF 'shared("ports.settings")' $M && rg -qF '/data/dg-ports/settings.json' $M && rg -qF 'cx.timer.every(1000' $M && rg -qF 'window()?.active === false' $M && rg -qF 'exec("kill"' $M && rg -qF 'cx.open_url(' $M && rg -qF 'openOverlay(' $M && rg -qF 'closeOverlay(' $M && rg -qF '.bg(t.chrome)' $M && rg -qF '.text_size(11.8)' $M && rg -q 'header\(t, \{' $M && rg -q 'iconButton\(t, ' $M && rg -q 'emptyState\(t, \{' $M && ! rg -q '#[0-9a-fA-F]{6}\b' $M && rg -qF 'export function parseLsof' $D/scan.js && rg -qF 'export function parseSs' $D/scan.js && rg -qF 'export function ownerOf' $D/scan.js && rg -qF 'export async function scanMachine' $D/scan.js && rg -qF 'export const INTERVALS = [2, 4, 10];' $D/settings.js
V2: bun test dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && F=dg-settings/mods/dg-settings/main.js && rg -qF 'this.group(t, "st-ports", "Ports", [' $F && rg -qF 'return `${appHome()}/data/dg-ports/settings.json`;' $F && rg -qF 'setShared("ports.settings"' $F && rg -qF 'this.toggle(t, "st-ports-on", on, (_e, cx) => this.updatePorts((o) => { o.enabled = !on; }, cx))' $F && rg -qF 'segmented(t, "st-ports-interval"' $F && rg -qF 'ports: "usage"' dg-settings/mods/dg-settings/sections.js && rg -qF 'this.portsGroup(t)' $F && ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' $F && test "$(rg -c 'layout\.switch|app\.theme' $F)" = 1 && rg -qF 'Ports: ' dg-settings/README.md && rg -qF 'data/dg-ports/settings.json' dg-settings/RECIPE.md
V3: bun test dg-nav/tests/layout.test.mjs && for f in setup/main-folders.json setup/main-folders-rail.json; do jq -e '[.. | objects | select(.id == "status-row")] as $r | ($r | length) == 1 and $r[0].type == "row" and $r[0].size.px == 28 and ([$r[0].children[].id] == ["status", "ports"]) and $r[0].children[0].content.mod == "dg-status-bar" and $r[0].children[0].size.weight == 1 and $r[0].children[1].content.mod == "dg-ports" and $r[0].children[1].size.px == 56' $f >/dev/null || exit 1; done && cmp -s setup/main-folders.json dg-workbench-layout/layouts/dg-workbench-layout.json && cmp -s setup/main-folders-rail.json dg-workbench-layout/layouts/dg-workbench-layout-rail.json && rg -qF 'dg-ports' dg-workbench-layout/RECIPE.md && rg -qF 'dg-ports' dg-workbench-layout/README.md
V4: R=dg-ports/README.md && C=dg-ports/RECIPE.md && for h in '## Quick start' '## Install' '## Usage' '## Requirements'; do rg -qF "$h" $R || exit 1; done && for h in '## What you see' '## How it behaves' '## Built from' '## Watch out' '## Done when'; do rg -qF "$h" $C || exit 1; done && rg -qF 'Settings > Status bar > Ports' $R && rg -qF 'status-row' $R && rg -qF '| [`dg-ports`](dg-ports/README.md) |' README.md && rg -qF 'VladTemp27/herdr-mods' NOTICE && rg -qF 'df13c8791d92eaf22b1601708a7664e7390bb30b' NOTICE
V5: bun test */tests/ && for m in dg-ports dg-settings dg-nav; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
```

## Decisions

1. **Name and shape.** Mod `dg-ports` (repo naming `dg-*`, a new original mod, so not in `forks.json`). Layout like every mod (`dg-desktop-toast`): `dg-ports/mods/dg-ports/{mod.json, main.js, *.js, *.svg}`, `dg-ports/tests/*.test.mjs` (`node:test`, run by `bun test`, `README.md:160`), `dg-ports/README.md` (headings Quick start, Install, Usage, Requirements, then "See RECIPE.md"), `dg-ports/RECIPE.md` (What you see, How it behaves, Built from, Watch out, Done when). `gpui-kit.d.ts` and `jsconfig.json` are gitignored (`.gitignore:2-3`), not created. `mod.json` exactly: `{ "place": "none", "title": "Ports", "overlay": { "kind": "popup", "width": 400, "height": 480 } }` (upstream's, retitled).
2. **Where it shows.** One mod, two views like upstream: the block instance (no `props.view`) draws the button and runs the scanner; the overlay instance (`props.view === "popup"`) draws the list from `shared("ports.live")` and never scans. The block sits in a new status row at the right end of the status bar in both setup layouts (Decision 6). Rejected: a pill inside `dg-status-bar` (a fork of Herdr's `workspace-status`, `forks.json`; its non-pluggable keys are hard-coded in dg-settings `USAGE_DEFAULTS`, `main.js:50`; and the scanner would still need a running instance of another mod); a floating block (`placement()` docs, `gpui-kit.d.ts:22720`: floating mods are draggable overlays and would cover the terminal or the bar's media pill and palette hint at `dg-status-bar/mods/dg-status-bar/main.js:1061-1063`).
3. **Look.** The button copies the bar's style from `dg-status-bar/mods/dg-status-bar/main.js:922-931` (`.bg(t.chrome)`, `.border_t(1)`, `.border_color(t.border)`, `.text_size(11.8)`, `.text_color(t.muted)`), with `h_flex().size_full().justify_center().items_center().gap(6)`, `svg("mods/dg-ports/plug.svg").size(13)`, the count of ports in spaces (`bySpace`; "Other processes" not counted), `.hover((s) => s.bg(t.hover).text_color(t.foreground))`, a tooltip `"N in spaces · M other"`. The popup uses a byte copy of look.js (`cmp` in V1, identity test in `dg-ports/tests/look-copy.test.mjs` like `dg-settings/tests/look-copy.test.mjs:6-9`): `panel(t, { id: "ports-popup" })` as the root, `header(t, { icon: "mods/dg-ports/plug.svg", title: "Ports", subtitle })`, one `caption(t, spaceName, count, { id })` per space (click runs `run("space.select", { id })` and closes the popup, as upstream), rows built on `cardRow(t, id)` (port in `font_family(settings().font_family)` bold, process name, bind address in `t.muted`), `iconButton(t, id, "mods/dg-ports/external.svg", "Open in browser", ...)` and `iconButton(t, id, "mods/dg-ports/stop.svg", "Stop", ..., { color: t.ansi1 })`, a folded "Other processes" caption, and `emptyState(t, { icon: "mods/dg-ports/plug.svg", title: "No listening ports", hint: "Servers you start in a space show here." })`. Every colour comes from `theme()`; no hex literal in `main.js` (V1). Because look.js reads `style.settings` on each call (`look.js:37`), the Look row restyles the popup like every panel.
4. **Shared values.** `ports.settings` = the raw object Settings saved (`{ enabled?, interval? }`), set by dg-settings on every change. `ports.live` = `{ bySpace: { [spaceId]: Port[] }, external: Port[] }` or `null` when off; `Port = { port, pid, name, bind, machine, reachable }`. The block publishes only when `JSON.stringify` differs (upstream: `setShared` redraws every mod).
5. **Settings.** File `${appHome()}/data/dg-ports/settings.json`, keys `enabled` (on unless `false`) and `interval` (2, 4 or 10 seconds, default 4). `dg-ports/mods/dg-ports/settings.js` (pure, exact):
   ```js
   // Settings of dg-ports, saved by Settings > Ports in data/dg-ports/settings.json and shared as "ports.settings".
   export const INTERVALS = [2, 4, 10];
   export function portsSettings(raw) {
     const o = raw && typeof raw === "object" ? raw : {};
     return { enabled: o.enabled !== false, interval: INTERVALS.includes(o.interval) ? o.interval : 4 };
   }
   export function parsePortsSettings(text) {
     try { return portsSettings(JSON.parse(text || "{}")); } catch { return portsSettings(null); }
   }
   ```
   The block reads the file once at start (`readTextFile`), then uses `portsSettings(shared("ports.settings") ?? this.fileRaw)` on each tick, so a Settings change applies within a second without a re-read. dg-settings follows the Sessions page pattern (`main.js:454-499`): `portsSettingsFile()`, `loadPortsSettings()`, `updatePorts(mutate, cx)` (raw object kept so unknown keys survive; `setShared("ports.settings", next)` right away; file write debounced 400 ms with `fs.mkdir` of `data/dg-ports` and `writeJsonGuarded`; error to `this.portsError` and a `notify` "Failed to save Ports settings"), and `portsTab(t)`:
   ```js
   portsTab(t) {
     const on = this.portsRaw?.enabled !== false;
     const every = [2, 4, 10].includes(this.portsRaw?.interval) ? this.portsRaw.interval : 4;
     return this.page(t, "ports", [
       this.group(t, "st-ports", "Live ports", [
         this.row(t, "Show live ports", "A plug button at the right end of the status bar counts the TCP ports listening in your spaces; click it for the list, Open in browser and Stop. Off: no scanning and no button.", this.toggle(t, "st-ports-on", on, (_e, cx) => this.updatePorts((o) => { o.enabled = !on; }, cx))),
         div().w_full().opacity(on ? 1 : 0.55).child(this.row(t, "Scan every", "How often the ports are listed while the window is active.", segmented(t, "st-ports-interval", [2, 4, 10].map((n) => ({ value: n, label: `${n} s` })), every, (v, cx) => this.updatePorts((o) => { o.interval = v; }, cx)))),
       ]),
     ], { error: this.portsError, footer: `Settings file: ${this.portsSettingsFile()}` });
   }
   ```
   Section entry, inserted right after the `usage` (Status bar) entry: `{ id: "ports", title: "Ports", icon: "mods/dg-ports/plug.svg", about: "Listening ports of your spaces, in the status bar" },`. `openSection` gains `if (id === "ports") cx.spawn(async (cx) => { await this.loadPortsSettings(); cx.notify(); });`. The render chain gains `: this.section === "ports" ? this.portsTab(t)` before the final `: this.sessionsTab(t)`. Toggle handlers take `(_e, cx)` (`docs/tasks/lessons.md`, dg-settings click handlers).
6. **Layout.** In both setup layouts the `status` block (`setup/main-folders.json:279-288`, `setup/main-folders-rail.json:220-229`) is replaced by:
   ```json
   {
     "id": "status-row",
     "type": "row",
     "size": { "px": 28 },
     "children": [
       { "id": "status", "type": "block", "size": { "weight": 1 }, "content": { "mod": "dg-status-bar" } },
       { "id": "ports", "type": "block", "size": { "px": 56 }, "content": { "mod": "dg-ports" } }
     ]
   }
   ```
   written in the files' 2-space, one-key-per-line style; then `bash tools/sync-layout.sh`. A row with a `weight` block and a `px` block already exists (`topbar` in `setup/main-folders.json`). 56 px fits a 13 px icon, a 6 px gap and a two-digit count [ACK], checked at Manual M1. `dg-nav/tests/layout.test.mjs` follows: `:80` expects `["tabs", "views", "status-row"]` and asserts `childIds(find("status-row"))` is `["status", "ports"]` and `find("ports").content?.mod === "dg-ports"`; `:165` expects `["topbar", "body", "status-row"]`; `:202` compares `findB("status-row")` with `find("status-row")`; test titles keep their meaning.
7. **Scanner** (`scan.js`, ported from upstream `live-ports/mods/live-ports/scan.js` at `df13c879`, Apache-2.0, with a header naming the changes). Listeners: `exec("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-F", "pcn"], { on })`, fallback `exec("ss", ["-ltnpH"], { on })`. Folder of each pid: `exec("lsof", ["-a", "-d", "cwd", "-F", "n", "-p", pids.join(",")], { on })`, fallback `readlink /proc/<pid>/cwd` through `sh -c`, cached per machine and pid. Git roots: `exec("git", ["rev-parse", "--show-toplevel"], { cwd, on })`, cached. (The same call exists inline in dg-files, dg-tasks and dg-changes; mods share code only by byte copy, so this port keeps its own copy.) Owners per space: its folder and the cwd of each of its panes, as git roots; deepest root wins (`path === root || path.startsWith(root + "/")`). Machines: this computer (`on` null) plus each machine in `machines()` holding spaces and not `"unavailable"`; `Promise.allSettled`, a failed machine keeps its last ports. `reachable` is true only for this computer; Open is hidden on any other machine. Windows and WSL are not supported (Non-goals). URL `http://localhost:<port>`. Exports: `parseLsof(text)`, `parseSs(text)` (both return `{ pid, name, bind, port }[]`, deduped on `pid:port`, sorted by port), `parseCwds(text)` (Map pid -> folder), `ownerOf(folder, owners)` (space id or null) where `owners` is `{ id: string, root: string }[]` (one entry per git root of a space, `id` = the space id); `groupPorts(listeners, cwds, owners)` returns `{ bySpace: { [spaceId]: { port, pid, name, bind }[] }, external: { port, pid, name, bind }[] }`; `scanMachine(exec, on, ctx)` with `ctx = { owners, cwdCache: Map, rootCache: Map }` returns the same shape with `machine: on` and `reachable` added to each port; `exec` is a parameter so tests pass a fake. `main.js` merges the per-machine results into `ports.live` (Decision 4).
8. **Timer and Stop.** The block runs `cx.timer.every(1000, tick)`. `tick`: when off, publish `null` once and close the popup if open, then return; skip while `window()?.active === false`, while a scan runs, or before `interval` seconds since the last scan. Stop: `exec("kill", [String(pid)], { on })` (SIGTERM, no confirmation, as upstream; Open question 1), then remove that port from `ports.live` at once; the next scan confirms. If `kill` rejects or fails, ignore it and leave the row; the next scan is the truth. A scan result always replaces `ports.live`, also when it lands after an optimistic removal. An interval change takes effect at the next tick (the elapsed check uses the current interval). `kill` is POSIX only, like the rest of the mod. Open: `cx.open_url(url)`.
9. **Credits.** `NOTICE` gains a paragraph: dg-ports is adapted from VladTemp27/herdr-mods `live-ports` (Apache License 2.0), `scan.js` ported from its `scan.js`, the button and popup logic follow its `main.js`; the popup UI is rebuilt on our look.js, and `plug.svg`, `external.svg`, `stop.svg` are its icons; the upstream commit read is `df13c8791d92eaf22b1601708a7664e7390bb30b`. Changes from upstream: our look.js popup, the Settings on/off switch and interval, the `dg-*` layout block. T1 fetches the upstream files with `gh api repos/VladTemp27/herdr-mods/contents/live-ports/mods/live-ports/<file>?ref=df13c8791d92eaf22b1601708a7664e7390bb30b --jq .content | base64 -d`. If the fetch fails, stop and report; do not rewrite the files from memory. The `scan.js` header names these deviations: Windows/WSL dropped, `reachable` only for this computer, `folder.svg` not used, exports as in Decision 7.

## Alternatives considered

- Status bar segment in `dg-status-bar` (`segments/index.js:1-19` registry, auto toggle in Settings > Status bar): the request is a new mod; item segments still need host code for their pill and popup (`segments/usage.js:1-4`, "The host keeps the hover/click handlers and the popup"), and the fork would drift further from Herdr's `workspace-status`.
- A rail page or side panel through `dg-nav` (`nav.js:22-31`): no count in sight, and it changes the rail, the keys and two stacks.
- Floating block like `dg-session-restore`: draggable overlay that would sit on the terminal or the bar (Decision 2).
- No layout change, README tells you where to add the block: nothing shows in our layouts, and the dg-nav layout test keeps a structure the product no longer wants.

## Non-goals

- Copy URL, a key binding, per-pane (not per-space) mapping, a process tree walk, UDP ports, Windows and WSL.
- Editing the person's dotfiles layout (`~/.config/herdr-app/layouts/main-folders.json` links to `~/src/dotfiles`).

## Risks

- A pulled gallery layout naming `dg-ports` before `./install.sh` links it is refused by Herdr (`dg-session-restore/README.md:30`); README of dg-ports and the layout docs say to run `./install.sh` after pulling.
- Off still leaves a 56 px empty strip of bar (fixed block width).
- `lsof` every 4 s costs some CPU; scans stop while the window is inactive or the mod is off.
- The Ports entry in Settings uses `mods/dg-ports/plug.svg` as icon; without dg-ports installed the icon is missing (the page still works). Accepted.
- plan-rail-layout-defaults V2 will fail after T3 (Prerequisites (1)).

## Rollback

Revert the T1, T2, T3 commits, or if none were made, `git checkout` the owned paths and delete `dg-ports/`. `data/dg-ports/settings.json` is read by nothing else and can stay. Run `./install.sh` (or remove the `~/.config/herdr-app/mods/dg-ports` link) after the revert.

## Context

- Mod layout and tests: `dg-desktop-toast/mods/dg-desktop-toast/mod.json:1`, `dg-usage/mods/dg-usage/mod.json:2-3`, `dg-desktop-toast/tests/model.test.mjs:1-3`, `dg-desktop-toast/README.md:7,13,41,56,63`, `dg-desktop-toast/RECIPE.md:12,34,64,90,112`, `README.md:13`, `README.md:157-162`, `.gitignore:2-3`.
- Install: `install.sh:29`, `install.sh:45-46`; `forks.json`; `NOTICE:1-41`.
- Settings: `dg-settings/mods/dg-settings/main.js:31-41` (`SECTIONS`), `:54` (`writeJsonGuarded`), `:101-110` (`openSection`), `:454-499` (Sessions pattern), `:740` (`toggle`), `:1209-1221` (render chain); `dg-settings/README.md:5,38,42,46`; `dg-settings/RECIPE.md:3,11,15,27,29`; consumer re-read pattern `dg-session-restore/mods/dg-session-restore/main.js:147-152`.
- Look: `dg-changes/mods/dg-changes/look.js:37` (`style()`), `:58` (`WC`), `:78` (`header`), `:90` (`iconButton`), `:159` (`caption`), `:169` (`emptyState`), `:198` (`cardRow`); `dg-settings/mods/dg-settings/style.js:37-43` (`THEMES`, `themeOf`); `dg-settings/tests/look-copy.test.mjs:6-9`; `dg-changes/tests/look-copies.test.js:8`.
- Status bar: `dg-status-bar/mods/dg-status-bar/main.js:922-931` (bar style), `:1061-1063` (right end); `dg-status-bar/mods/dg-status-bar/segments/index.js:1-30`.
- Layouts: `setup/main-folders.json:279-288`, `setup/main-folders-rail.json:220-229`, `tools/sync-layout.sh:8-9`, `dg-nav/tests/layout.test.mjs:22-23,77-82,141-144,164-165,194-204`, `dg-workbench-layout/RECIPE.md:20,37,38`, `dg-workbench-layout/README.md:47`.
- Herdr API: `dg-agents/mods/dg-agents/gpui-kit.d.ts:22375` (`exec` with `on`), `:22383` (`appHome`), `:22390` (`readTextFile`), `:22518` (`machines`), `:22521` (`spaces`), `:22616` (`panes`), `:22839-22843` (`openOverlay`, `closeOverlay`), `:20673` (`timer.every`).
- Upstream live-ports (researcher, 2026-12-12): status-bar button with a popup; scan every 4 s while the window is active; `lsof` then `ss`; ports mapped to spaces by the listener's folder inside a space's git checkout; Open and Stop; no settings; `mod.json` `{ "place": "none", "title": "Live Ports", "overlay": { "kind": "popup", "width": 400, "height": 480 } }`; files `main.js`, `scan.js`, `mod.json`, `plug.svg`, `folder.svg`, `external.svg`, `stop.svg` (`gh api`, 2026-12-12).
- Subagents: 6 explorers (cheap tier) and 1 researcher started; explorer-5 (settings on/off and polling patterns) sent no reply, so those facts were read directly (`main.js:454-499`, upstream timer). Consultants: none; the planner runs on the strong tier, which consults nobody. Decision facts re-read directly: `SECTIONS`, Sessions page, status bar style, both layouts, the dg-nav layout test, `sync-layout.sh`, `NOTICE`.

## Task detail

### T1 The dg-ports mod
1. Fetch upstream `scan.js`, `main.js`, `plug.svg`, `external.svg`, `stop.svg` at the pinned commit (Decision 9). Copy the three icons as they are.
2. `cp dg-changes/mods/dg-changes/look.js dg-ports/mods/dg-ports/look.js` (byte copy, never edit).
3. Write `mod.json` (Decision 1), `settings.js` (Decision 5, exact), `scan.js` (Decision 7, port with a header naming the changes and the upstream commit).
4. Write `main.js`: imports from `herdr` (`exec`, `spaces`, `panes`, `machines`, `window`, `shared`, `setShared`, `openOverlay`, `closeOverlay`, `props`, `run`, `theme`, `settings`, `readTextFile`, `appHome`) and from `gpui-kit` (the element builders, as upstream's `main.js` and `dg-status-bar/.../main.js` import them); `cx` is the argument of the block's render and of `cx.timer.every` callbacks; the button and popup of Decisions 2, 3, 8; settings of Decision 5; popup placement: copy the `openOverlay` call and the anchor/bounds computation of upstream's `main.js` (fetched in step 1) and keep it above the button with right edges aligned; if upstream's anchoring cannot work in a 56 px cell, stop and report. "Other processes" starts folded and a click on its caption toggles it; spaces are listed in `spaces()` order, ports in a space sorted by port, rows as Decision 3. These behaviours are checked only by Manual M1, M2 and M4.
5. Tests (Tests section). `look-copy.test.mjs` compares the file with `dg-changes`' copy, like `dg-settings/tests/look-copy.test.mjs`.
6. `dg-ports/README.md`: what it does; Install `./install.sh dg-ports` (and run `./install.sh` after a pull that adds a mod); our layouts already hold the block; for your own layout, replace the status block with the `status-row` JSON of Decision 6; Usage (button, popup, Open, Stop, "Other processes", Settings > Ports on/off and Scan every); Requirements (`lsof` or `ss`, `git`); "See RECIPE.md". `dg-ports/RECIPE.md` with the five headings, naming `ports.live`, `ports.settings`, `data/dg-ports/settings.json`, the commands of Decision 7 and the look.js copy rule.
7. `README.md`: after the `dg-status-bar` row, add `| [\`dg-ports\`](dg-ports/README.md) | A plug button in the status bar counting the ports your spaces listen on; its popup opens or stops them |`. Leave the other job's uncommitted lines alone.
8. `NOTICE`: append Decision 9's paragraph.
9. Run V1 and V4 last and return their output.

### T2 Ports page in Settings
1. `main.js`: the `SECTIONS` entry, the `openSection` line, the four methods after `sessionsTab` (Decision 5; `updatePorts` mirrors `updateSessions` at `:466-481` with `setShared("ports.settings", next)` after `this.portsRaw = next`), and the render-chain branch.
2. `README.md:5` and `:38` add "Ports" after "Status bar" in the section lists; after `:42` add `- Ports: Show live ports (on unless turned off) and Scan every 2, 4 or 10 s, for dg-ports.`; `:46` adds Ports to the list of pages that save `data/<mod>/settings.json`. `RECIPE.md:3` and `:11` add Ports to the lists; after `:15` add the Ports bullet (`enabled`, `interval`); `:27` adds Ports to the files list and to the pages that publish a shared key; after `:29` add `- Ports tab: reads and writes data/dg-ports/settings.json (read by dg-ports) and sets the shared ports.settings.`
3. Run V2 last and return its output.

### T3 Layouts
1. Replace the `status` block in both setup layouts with Decision 6's row; run `bash tools/sync-layout.sh`.
2. Update `dg-nav/tests/layout.test.mjs` (Decision 6).
3. `dg-workbench-layout/RECIPE.md:20`: the status row holds `status` (`dg-status-bar`, the rest of the width) and `ports` (56 px, `dg-ports`); `:37` add `dg-ports` to the mod list; `:38` end the work column with the status row. `README.md:47` adds a Ports bullet: the plug button at the right end of the bar (`dg-ports`), and that `./install.sh` must run after a pull that adds a mod.
4. Run V3 and V5 last and return their output.

## Tests

- T1 `dg-ports/tests/scan.test.mjs` (`node:test`, run by bun):
  - happy: `parseLsof` on a sample with two pids, an IPv4 `*:3000`, an IPv6 `[::1]:5173` and a repeated `pid:port` gives one entry per `pid:port`, sorted by port, with `name` and `bind`.
  - happy: `parseSs` on two `ss -ltnpH` lines (`users:(("node",pid=123,fd=20))`) gives the same shape.
  - happy: `ownerOf("/repo/app/web", owners)` with roots `/repo/app` and `/repo` picks the deeper one; `groupPorts` puts a port under its space.
  - edge: `ownerOf("/repo-other", [{ root: "/repo" }])` is null (prefix without `/`); a listener with no known folder goes to `external`; `parseLsof("")` is `[]`.
  - edge: `scanMachine` with a fake `exec` whose `lsof` call rejects uses the `ss` output.
- T1 `dg-ports/tests/settings.test.mjs`: `portsSettings(null)` is `{ enabled: true, interval: 4 }`; `{ enabled: false, interval: 10 }` kept; `interval: 3` falls back to 4; `parsePortsSettings("not json")` gives the defaults.
- T1 `dg-ports/tests/look-copy.test.mjs`: the copy equals `dg-changes`' look.js.
- T2: no new pure code (the page reads two keys inline, like `sessionsTab`); the existing dg-settings tests (`bun test dg-settings/tests`) and `herdr-app check` (V2).
- T3: the updated `dg-nav/tests/layout.test.mjs` cases (status row, ports block, layout B equal) and the full suite (V5).

## Manual steps

Validated by build/tests only, NOT tested live, until the person runs these. Before: `./install.sh dg-ports` (links the mod), then pick our layout (Settings > Style > Layout) or add the block of Decision 6 to your own layout; reload Herdr.
- M1: the plug button shows at the right end of the status bar, same colour and text size as the bar; the count fits in 56 px. Start `python3 -m http.server 8123` in a space's terminal: within 4 s the count goes up; the popup lists 8123 under that space.
- M2: Open launches the browser at `http://localhost:8123`; Stop ends the server and the row leaves the list; a port of a process outside every space shows under "Other processes".
- M3: Settings > Ports > Show live ports off: the button area is empty, an open popup closes, no `lsof` runs (`pgrep -f 'lsof -nP -iTCP'` stays empty for 10 s); on again: the button comes back. Scan every 10 s: a new server shows within 10 s. Restart Herdr: the choices are kept.
- M4: Settings > Style > Look: Herdr, then Workbench: the popup header, rows and buttons restyle like the other panels.
- M5: on a remote machine that holds a space, its ports are listed with no Open button.

## Todo

- [x] T1 dg-ports mod, tests, docs, repo row, NOTICE (V1, V4)
- [x] T2 Ports page in Settings (V2)
- [x] T3 status row in both layouts, layout test, layout docs (V3, V5)
- [ ] Manual M1-M5 (live)

## As built at close

## Baseline
```text
7fee54285fc46c542431058de1a25e97928c464d
?? docs/tasks/plan-gallery-marketing.md
?? docs/tasks/plan-live-ports.md
```

- V2: the clause `! rg -q 'layout\.switch|app\.theme'` could not pass (`run("layout.switch", ...)` already at HEAD in the Style page's layout picker); changed to `test "$(rg -c 'layout\.switch|app\.theme' $F)" = 1`.
- T1: `h_flex` and `v_flex` come from `gpui-base`, not `gpui-kit`; extra export `spaceOwners`; upstream's `live-ports.open` key command dropped; `tick` returns early under `herdr-app check`.
- plan-rail-layout-defaults check 2 now fails, as accepted in Prerequisites (1).
- Planner: strong/high, 179449 tokens, explorers 7, follow-ups 0, consult 0, plan-review 0/8/8.
