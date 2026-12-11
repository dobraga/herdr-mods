# Plan: one header look, one Herdr logo, and a Style page in Settings

Status: checks pass (V1, V2, V3, V4, owns) on 2026-12-11; validated by checks only, NOT tested live.

## Goal

The Spaces header looks like every other side panel header, and its top lines up with the rail's top. The Herdr logo shows once, in the rail. A new Settings page, Style, sets corner rounding, density, header style and accent for every panel that draws with the shared look.js (Tasks, Dashboard and Usage follow later).

## Approach

```mermaid
flowchart LR
  S[Settings: Style page] -- corners, density, header --> F[(style file)] & K{{shared style value}}
  K --> L[shared look file in every panel mod, rail and Spaces header]
  S -- accent --> H[(Herdr's own settings: accent colour)] --> T[theme accent in every panel and terminal]
```

- The shared look file reads the style value itself, so no panel code changes. Alternative, pass the style from each panel: touches every caller.
- The accent goes into Herdr's own settings as a colour override, so all 78 hand-written accent uses follow too. Alternative, the look file overrides accent: only its helpers would change colour.
- The rail and the Spaces header get the same look file, kept identical by the existing copy test.

## Steps

- T1 Shared look reads the style; copies into rail and Spaces header
- T2 Settings Style page: corners, density, header, accent
- T3 Rail top and Spaces header aligned; logo only on the rail

## Tests

- V1 Look copies identical; style rules unit-tested; panel mods still load.
- V2 Style page saves and publishes; earlier Settings checks still hold.
- V3 Rail and Spaces header load; logo gone from the header and its docs.
- V4 Every touched suite and mod check passes.
- Manual: corners, density, header style switch live in every panel.
- Manual: rail top and the Spaces, Explorer, PRs, Skills, Inbox and Settings headers line up at all densities (Tasks, Dashboard and Usage keep 46 px).
- Manual: custom accent recolours everything; Theme brings it back.
- Manual: one logo; Spaces header buttons and window drag work.

## Risks

- Settings writes Herdr's own settings file for the accent. If Herdr changed it at that moment, the save fails with a message and nothing is lost.
- Tasks, Dashboard and Usage draw their own headers, so they keep 46 px and soft corners for now.

## Open questions

- The accent is saved in Herdr's own settings, not in the style file? Default: yes.
- Tasks, Dashboard and Usage headers stay out of v1 (Tasks is being reworked by the workflow-canvas plan)? Default: yes, follow-up plan.
- The Spaces header title is "Spaces" with the subtitle "N spaces"? Default: yes.
- Density: compact 38/24/20, default 46/28/24, comfortable 52/32/28 (header/field/control px); Round = 1.5x today's radius, Square = 0? Default: yes.
- M2: Brand resize runs `layout.resize` from `render` on a block not marked resizable ([UNVERIFIED]). Default: keep it, M2 verifies it live; if it fails, drop the resize and keep the header at the top (spare height shows below).
- N-git: `docs/tasks/plan-rail-git-tabs.md` now exists (draft, untracked) and also edits `dg-nav/mods/dg-nav/main.js`. Which plan runs first? Default: rail-style first (smaller); rail-git-tabs then starts from its files.

# Spec

Terms: Herdr = the desktop terminal app these mods run in; mod = one plugin folder `dg-*/mods/dg-*` with `mod.json` and `main.js`, which loads files only from its own folder; look file = `look.js`, the shared UI helpers (source `dg-changes/mods/dg-changes/look.js`, byte copies in other mods); holders = the mods with a look.js copy: dg-skills, dg-inbox, dg-prs, dg-settings, dg-spaces (today) plus dg-nav and dg-workspace-chrome (new); `shared(key)` / `setShared(key, value)` = Herdr's cross-mod values, every mod re-renders when one is set (`~/.config/herdr-app/AGENTS.md:1489`, `:1270`); `style.settings` = the new shared key holding `{corners, density, header}`; style file = `${appHome()}/data/style/settings.json`; `appHome()` = Herdr's config folder `~/.config/herdr-app`; Herdr settings file = `${appHome()}/settings.json`, applied live, whose `colors` overrides theme colours by name (`AGENTS.md:84`, `:985`); `theme()` = Herdr's colour table (`t.accent`, `t.chrome`, ...); `herdr-app check <dir>` = Herdr's mod validator, prints "check passed"; rail = the 44 px icon column drawn by dg-nav; brand = the 46 px layout block on top of the Spaces side panel, drawn by dg-workspace-chrome (`setup/main-folders.json:58-66`); side panel = a panel shown in the side bar (Spaces, Files, Changes, PRs, Tasks, Inbox); Style page = the new Settings section `style`; `styleOf(raw)` = the new pure look.js function that turns a raw `style.settings` into resolved numbers; `style()` = `styleOf(shared("style.settings"))`; `writeTextFile(file, text, expected)` = Herdr's write that fails when the file no longer holds `expected`; plan stems (plan-openbot-rail, plan-spaces-picker, plan-settings-rework, plan-machine-chips, plan-session-hibernate, plan-machine-follow, plan-visual-polish-explorer-skills-inbox, plan-quick-open-files-tab, plan-workflow-canvas, plan-tasks-detail-look) = files `docs/tasks/<stem>.md`; plan-rail-git-tabs = `docs/tasks/plan-rail-git-tabs.md` (draft). gpui-kit / gpui-base = Herdr's UI element libraries (unresolvable outside Herdr, so tests mock them); RECIPE.md = a mod's how-it-is-built doc; `./install.sh` = the repo script that links every mod into `~/.config/herdr-app/mods`; `frame/` = Herdr's built-in asset folder (icons such as `frame/settings/palette.svg`); `cx` = the render/event context Herdr passes (`cx.notify()` re-renders, `cx.spawn` runs async work); `Input` = Herdr's text field element; `spaces()` = Herdr's list of spaces; `checking()` = true while Herdr is only validating a mod; `layout()` = Herdr's layout tree, `find(tree, id)` is the helper in dg-workspace-chrome that returns the node with that id; `layout.resize` = the Herdr command `run("layout.resize", { id, px })`; chrome = the layout region holding `brand` and the side panel list.

## Scope

Repo `/home/dobraga/src/herdr-mods`, branch `feat/openbot-top5` (the work joins its open PR). Changed ranges at `8503ead` (workers find each by its text; line numbers are a guide):

- T1: `dg-changes/mods/dg-changes/look.js:1-151` (header comment `:1-6`, imports `:8-9`, every helper `:25-151`), behaviour change: yes. The five holder copies replaced whole by the new source. New `dg-nav/mods/dg-nav/look.js` and `dg-workspace-chrome/mods/dg-workspace-chrome/look.js` (copies, not imported until T3). `dg-changes/tests/look-copies.test.js:1-17`; new `dg-changes/tests/look-style.test.js`; `dg-changes/RECIPE.md`, the `- Shared look:` line (`:56` at `8503ead`, `:59` in the working tree; a sentence appended, the existing words kept). Behaviour change: yes.
- T2: `dg-settings/mods/dg-settings/main.js:3-26` (imports), `:28-37` (`SECTIONS`), `:49-58` (`init`: a new input), `:82-90` (`openSection` loaders), new methods after `spacesTab` (`:928-937`), `:1038-1050` (page switch); new `dg-settings/mods/dg-settings/style.js` and `dg-settings/tests/style.test.mjs`; `dg-settings/README.md:5`, `:38`, `:45`; `dg-settings/RECIPE.md:3`, `:11`, `:23`, `:26`, `:41`. Behaviour change: yes.
- T3: `dg-nav/mods/dg-nav/main.js:14` (imports), `:24-30` (`init`), `:114-116` (rail top); `dg-nav/RECIPE.md:7`, `:9`; `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:1-3` (imports), `:49-56` (the header branch of `render`); `dg-workspace-chrome/README.md:5`, `:51`, `:61`; `dg-workspace-chrome/RECIPE.md:3`, `:13`, `:24`, `:54`, `:66`, `:80`; `dg-workbench-layout/RECIPE.md:12`. Behaviour change: yes (docs: no).
- Not touched: the layout files (`brand` stays 46 px there; T3 resizes it live), `dg-tasks`, `dg-dashboard`, `dg-usage` (own headers, Open question 2), every mod's own `.rounded(` calls outside look.js (316, `rg -c`, 2026-12-11), the footer branch of dg-workspace-chrome (no longer in the layout), Herdr's `frame/` files.

Prerequisites: HEAD `ed186f7` (`git rev-parse --short HEAD`, 2026-12-11). `git status --short` (2026-12-11) shows only `docs/tasks` files: `docs/tasks/plan-session-hibernate.spec.md` (M); `docs/tasks/archive/2026-12-remote-media-preview.md`, `docs/tasks/plan-rail-git-tabs.md`, `docs/tasks/plan-workflow-canvas.md`, `docs/tasks/plan-rail-style.md` (this plan) (??). Every other owned path is clean. Tools on PATH: `bun` 1.3.11, `herdr-app`, `rg`, `python3`, `cmp` (`which`, 2026-12-11). Baseline (planner, 2026-12-11, at `ded2ae1`; V4 re-run passes on the tree at `8503ead`), `bun test <mod>/tests` pass/fail: dg-changes 99/0, dg-settings 18/0, dg-spaces 36/0, dg-nav 40/0, dg-inbox 49/0, dg-prs 15/0, dg-skills 50/0; `herdr-app check` passes for dg-changes, dg-settings, dg-spaces, dg-nav, dg-inbox, dg-prs, dg-skills, dg-workspace-chrome; the six look.js copies have one md5 (`md5sum`, 2026-12-11). `bun:test` `mock.module` mocks the unresolvable imports `gpui-kit`, `gpui-base` and `herdr` (scratchpad spike, bun 1.3.11, 2026-12-11). Live checks need the mods linked: `dg-nav` is not in `~/.config/herdr-app/mods` (`ls`, 2026-12-11), so Manual M1 runs `./install.sh` first. Open plans that name owned paths (file ownership conflicts; another plan's checks are written `its check #n`): (1) `plan-openbot-rail` (checks pass, Manual M1-M8 open, not archived) owns `dg-nav/mods/dg-nav/main.js`, `dg-nav/RECIPE.md`, `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`, its README and RECIPE, `dg-workbench-layout/RECIPE.md`, and names `dg-changes/RECIPE.md` (other lines). It pins: check #2 `bun test dg-nav/tests/...`, `herdr-app check dg-nav`, no `toggle-split|nav\.json|nav\.model|renameSection` in dg-nav `main.js`; check #5 `dg-nav.toggle-side` in the chrome `main.js` and its mod check; check #6 no `left nav|changes split|terminals split|toggle-split|nav section` in those docs. V3 here repeats each pin. Its Decision 4 puts the logo at the rail top: kept. Its Manual M2/M3 look at the rail and side panels; run them after this plan lands or together. (2) `plan-spaces-picker` (draft, waiting for its Gate) owns all six look.js copies and `dg-changes/RECIPE.md`, and pins in `dg-changes/mods/dg-changes/look.js` `o\.menu\(cx\)`, `bg\(o\.dot\)`, `Spaces \(dg-spaces\)`, and in `dg-changes/RECIPE.md` `dg-prs, dg-settings and dg-spaces, checked` (its checks #1, #2). T1 keeps all four strings (V1 checks them). If it runs later, its look.js edit must start from this plan's look.js and copy to seven holders. (3) `plan-settings-rework` (checks pass) owns `dg-settings/README.md` and pins `dg-settings/mods/dg-settings/main.js`: forbidden method names `look|...|change|save` and no `settings\(\)` or `app\.theme` (its check #3), no section id `look|keyboard|machines|alerts|updates|privacy` (#4), `header\(t, \{`, `segmented\(t, "st-sidebar"` (#7). V2 here repeats them; the Style page id is `style`, its methods avoid those names. (4) `plan-machine-chips` (checks pass, its check #4), `plan-session-hibernate` (#6) and `plan-machine-follow` (#10, #12) pin other strings of `dg-settings/mods/dg-settings/main.js`, run `dg-settings/tests` and name `dg-settings/README.md`; `plan-project-search` (implemented on its own branch) owns `dg-settings/mods/dg-settings/main.js`, `dg-settings/README.md`, `dg-settings/RECIPE.md`. T2 leaves their lines alone and appends; V4 runs the suite. (5) `plan-visual-polish-explorer-skills-inbox` (checks pass) runs `dg-changes/tests/look-copies.test.js` (its check #1) and names `dg-changes/RECIPE.md`; the extended test still passes once T1 creates the two new copies. (6) `plan-exec-limit` (draft) and `plan-perf-resources` (checks pass) each append a bullet to `dg-changes/RECIPE.md` `## Watch out` and pin `exec-limit` there; `plan-powertools-learnings` (checks pass) pins `Files \| Changes \| History \| Search` in it. T1 edits only line 56 and keeps those words. (7) `plan-session-restore` (implemented on its own branch) edits `dg-workbench-layout/RECIPE.md` (floating block, mods list); T3 edits only line 12. (8) `plan-quick-open-files-tab` (checks pass, merged at `8503ead`, not archived) owns `dg-changes/RECIPE.md` (its Quick Open lines) and cites `dg-settings/mods/dg-settings/main.js:58`, `:761` in its Context only; T1 keeps its lines. (9) `plan-workflow-canvas` (draft) rewrites the dg-tasks header (`dg-tasks/mods/dg-tasks/main.js:738-750`); this plan leaves dg-tasks alone (Open question 2). (10) `plan-rail-git-tabs` (draft, written 2026-12-11) changes the rail items and pages in `dg-nav/mods/dg-nav/main.js`, as this plan does (rail top). Whichever runs second starts from the first's files and re-reads `dg-nav/mods/dg-nav/main.js`; see Open question N-git.

## Task Table

| task | effort | model | owns | depends on | group | check |
|---|---|---|---|---|---|---|
| T1 Shared look reads `style.settings`: `styleOf` and `style()` in look.js; every helper takes corners and heights from it; plain header; copies to the five holders plus dg-nav and dg-workspace-chrome; copy test extended; style unit test; RECIPE sentence | medium | mid | Modify `dg-changes/mods/dg-changes/look.js`; Modify `dg-skills/mods/dg-skills/look.js`; Modify `dg-inbox/mods/dg-inbox/look.js`; Modify `dg-prs/mods/dg-prs/look.js`; Modify `dg-settings/mods/dg-settings/look.js`; Modify `dg-spaces/mods/dg-spaces/look.js`; Create `dg-nav/mods/dg-nav/look.js`; Create `dg-workspace-chrome/mods/dg-workspace-chrome/look.js`; Modify `dg-changes/tests/look-copies.test.js`; Create `dg-changes/tests/look-style.test.js`; Modify `dg-changes/RECIPE.md` | - | 1 | V1 |
| T2 Settings Style page: corners, density, header style saved to the style file and published as `style.settings`; accent written to Herdr's settings `colors.accent`; pure helpers and tests; README and RECIPE | medium | mid | Modify `dg-settings/mods/dg-settings/main.js`; Create `dg-settings/mods/dg-settings/style.js`; Create `dg-settings/tests/style.test.mjs`; Modify `dg-settings/README.md`; Modify `dg-settings/RECIPE.md` | T1 | 2 | V2, V4 |
| T3 Rail top row at the header height and seeding `style.settings`; Spaces header = look.js `header` with the layers tile, no logo, brand block resized to the header height; docs | medium | mid | Modify `dg-nav/mods/dg-nav/main.js`; Modify `dg-nav/RECIPE.md`; Modify `dg-workspace-chrome/mods/dg-workspace-chrome/main.js`; Modify `dg-workspace-chrome/README.md`; Modify `dg-workspace-chrome/RECIPE.md`; Modify `dg-workbench-layout/RECIPE.md` | T1 | 2 | V3, V4 |
| T4 Verify and close: run verify_plan.py | low | cheap | Modify `docs/tasks/plan-rail-style.md` | T1, T2, T3 | 3 | `python3 -I /home/dobraga/.claude/skills/plan-tasks/verify_plan.py docs/tasks/plan-rail-style.md` exits 0 or 1 (run by the session; read-only except the plan, its spec and their archive/ paths) |

Order: group 1 (T1), group 2 (T2 and T3 in parallel; owns are disjoint), group 3 (T4).

## Checks

```verify
V1: bun test dg-changes/tests/look-copies.test.js dg-changes/tests/look-style.test.js dg-settings/tests/look-copy.test.mjs dg-spaces/tests/look-copy.test.mjs && for m in dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome; do cmp -s $m/mods/$m/look.js dg-changes/mods/dg-changes/look.js || exit 1; done && F=dg-changes/mods/dg-changes/look.js && rg -qF 'shared("style.settings")' $F && rg -qF 'export function styleOf' $F && rg -qF 'export const style' $F && ! rg -q '\.rounded\([0-9]' $F && ! rg -q '\.h\((46|28|24|22)\)' $F && rg -q 'o\.menu\(cx\)' $F && rg -q 'bg\(o\.dot\)' $F && rg -q 'Spaces \(dg-spaces\)' $F && rg -qF '"dg-nav"' dg-changes/tests/look-copies.test.js && rg -qF '"dg-workspace-chrome"' dg-changes/tests/look-copies.test.js && rg -qF '"styleOf"' dg-changes/tests/look-copies.test.js && rg -q 'dg-prs, dg-settings and dg-spaces, checked' dg-changes/RECIPE.md && rg -qF 'style.settings' dg-changes/RECIPE.md && for m in dg-changes dg-skills dg-inbox dg-prs dg-settings dg-spaces; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
V2: bun test dg-settings/tests/style.test.mjs dg-settings/tests && herdr-app check dg-settings/mods/dg-settings 2>&1 | grep -q 'check passed' && F=dg-settings/mods/dg-settings/main.js && rg -qF 'id: "style"' $F && rg -qF 'frame/settings/palette.svg' $F && rg -qF 'setShared("style.settings"' $F && rg -qF '/data/style/settings.json' $F && rg -qF '${appHome()}/settings.json' $F && rg -qF 'this.styleTab(t)' $F && rg -q 'segmented\(t, "st-style-corners"' $F && rg -q 'segmented\(t, "st-style-density"' $F && rg -q 'segmented\(t, "st-style-header"' $F && rg -q 'segmented\(t, "st-style-accent"' $F && rg -qF 'from "./style.js"' $F && rg -q 'import \{[^}]*\bstyleOf\b[^}]*\} from "\./look\.js"' $F && ! rg -q '^  (async )?(look|keyboard|machines|loadMachines|machineAction|olderCore|machineRow|alerts|updates|privacy|report|layoutPicker|appearancePicker|themePicker|fontButton|fontList|preview|loadPreviews|change|save)\(' $F && ! rg -q 'option_as_alt|telemetry\(\)|app\.zoom_in|"machine", "ls"|settings\(\)|layout\.switch|app\.theme' $F && ! rg -q 'id: "(look|keyboard|machines|alerts|updates|privacy)"' $F && rg -q 'header\(t, \{' $F && rg -q 'segmented\(t, "st-sidebar"' $F && rg -qF 'Style' dg-settings/README.md && rg -qF 'style.settings' dg-settings/RECIPE.md && rg -qF 'colors.accent' dg-settings/RECIPE.md
V3: bun test dg-nav/tests && for m in dg-nav dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done && N=dg-nav/mods/dg-nav/main.js && rg -qF 'from "./look.js"' $N && rg -qF 'frame/welcome/herdr.png' $N && rg -qF 'style().headerH' $N && rg -qF '/data/style/settings.json' $N && rg -qF 'setShared("style.settings"' $N && ! rg -q 'toggle-split|nav\.json|nav\.model|renameSection' $N && C=dg-workspace-chrome/mods/dg-workspace-chrome/main.js && ! rg -qF 'herdr.png' $C && rg -qF 'from "./look.js"' $C && rg -qF 'header(t, {' $C && rg -qF 'layers.svg' $C && rg -qF '"layout.resize", { id: "brand"' $C && rg -qF 'dg-nav.toggle-side' $C && ! rg -q -i 'herdr\.png|logo' dg-workspace-chrome/README.md dg-workspace-chrome/RECIPE.md && rg -qF 'herdr.png' dg-nav/RECIPE.md && rg -qF 'Style page' dg-nav/RECIPE.md && rg -qF 'Style page' dg-workbench-layout/RECIPE.md && ! rg -q -i 'left nav|changes split|terminals split|toggle-split|nav section' dg-nav dg-workspace-chrome dg-workbench-layout --glob '*.md'
V4: bun test dg-changes/tests dg-settings/tests dg-spaces/tests dg-nav/tests dg-inbox/tests dg-prs/tests dg-skills/tests && for m in dg-changes dg-settings dg-spaces dg-nav dg-inbox dg-prs dg-skills dg-workspace-chrome; do herdr-app check $m/mods/$m 2>&1 | grep -q 'check passed' || exit 1; done
```

User decisions (2026-12-11, in chat): 1 the Herdr panel header and the rail top follow the look.js header; 2 the logo stays only in the rail, the Spaces header uses the layers tile; 3 the style lives in Settings, persisted in `data/style/settings.json` and published as `style.settings` (Decision 2 departs from this only for the accent); 4 look.js reads the style itself; 5 scope is global, no per-panel override, options v1: corners, density, accent, header style.

## Decisions

1. **look.js reads the style itself** (user decision 4). It adds `import { shared } from "herdr";` (sub-files of a mod already import from `"herdr"`, e.g. `dg-changes/mods/dg-changes/files-tree.js:227`) and two exports:
   ```js
   const CORNERS = { square: 0, soft: 1, round: 1.5 };
   const DENSITY = {
     compact: { headerH: 38, field: 24, control: 20 },
     default: { headerH: 46, field: 28, control: 24 },
     comfortable: { headerH: 52, field: 32, control: 28 },
   };
   export function styleOf(raw) { /* corners ∈ CORNERS else "soft"; density ∈ DENSITY else "default"; header ∈ {"tile","plain"} else "tile" (Object.hasOwn, never `in`) */
     return { corners, density, header, ...DENSITY[density], r: (n) => Math.round(n * CORNERS[corners]) };
   }
   export const style = () => styleOf(shared("style.settings"));
   ```
   Each helper calls `const s = style();` once. Corners: every `.rounded(n)` in the file becomes `.rounded(s.r(n))` with today's `n` (tile 8/10, iconButton 6, segmented 8 and 6, pill 6, meta 5, tag 4, statusLetter 4, caption count chip 4, button 7, cardRow 9, field 7); the segmented option's 5 px dot becomes `.rounded_full()` (a dot stays round; `bg(o.dot)` is kept). Heights: header `h(s.headerH)`; field `h(s.field)`; segmented option `h(s.control)`; iconButton default `size = null`, then `size ?? s.control`; pill `h(s.control - 2)`; button default `h = null`, then `h ?? s.field - 2`. meta (18), tag (16), statusLetter (16) keep their sizes. Header style: `s.header === "plain"` drops the tile and the subtitle (title and `right` stay). With no `style.settings`, `styleOf` returns today's numbers, so nothing changes until the person picks a style. The header comment's "No state, no herdr calls" becomes "No state; the only herdr call is `shared("style.settings")`", and it lists the seven holders (keeping the words `Spaces (dg-spaces)`). Re-render is free: setting a shared value re-renders every mod (`~/.config/herdr-app/AGENTS.md:1489`).
2. **Accent goes to Herdr's own settings, not through look.js.** 78 `t.accent` uses outside look.js in 22 files (`rg -c`, 2026-12-11) would ignore a look.js override. Herdr's settings file takes `"colors": {"accent": "#rrggbb"}`, applied live, for panels and terminals (`AGENTS.md:84`, `:480-483`, `:985`); the person's file has no `colors` today and the layout sets no `theme` or `colors` (`python3`, `rg`, 2026-12-11), so the override is not shadowed. Herdr's native Settings has no accent picker (`~/.config/herdr-app/frame/settings/main.js`, `rg accent`, 2026-12-11). The Style page reads `colors.accent` back to show its state; "Theme" deletes the key (and `colors` when empty). This departs from user decision 3 (everything in the style file): Open question 1.
3. **Style page (dg-settings).** `SECTIONS` gets, after `spaces`: `{ id: "style", title: "Style", icon: "frame/settings/palette.svg", about: "Corners, density, header and accent of every panel" }` (the `frame/` path form is already used by `chat`, `main.js:35`). `openSection` loads it like the others (`main.js:82-90` pattern). Methods (names chosen to stay clear of plan-settings-rework V3's forbidden list and of the lowercase text `settings()`): `styleFile()` = `` `${appHome()}/data/style/settings.json` ``; `herdrSettingsFile()` = `` `${appHome()}/settings.json` ``; `loadStyleSettings()` reads the style file through `cleanStyle`, stores `this.styleSettings`, runs `setShared("style.settings", ...)`, and reads `colors.accent` of the Herdr settings file into `this.accent` (null when absent); `updateStyleSettings(patch, cx)` copies `updateFilesSettings` (`main.js:552-570`: merge, `setShared`, `fs.mkdir` of `data/style`, `writeTextFile` with the old text, `notify` on error); `setAccent(hex, cx)` reads the Herdr settings text, writes `JSON.stringify(withAccent(parsed, hex), null, 2) + "\n"` with that text as `expected`, then sets `this.accent`, or sets `this.styleError` and notifies. A missing or empty file counts as `{}` with the text read (`""`) as `expected`. Text that is not valid JSON, or parses to something other than a plain object, sets `styleError` to "Herdr's settings.json is not valid JSON; fix it first" and writes nothing; `submitAccent(cx)` takes `this.accentInput.value().trim()`, calls `setAccent` when `isHex`, else sets `this.styleError = "Use #rrggbb, for example #ff8800"`; `styleTab(t)` draws `this.page(t, "style", [...], { error: this.styleError, footer })`. `init` adds `this.accentInput = InputState.new({ placeholder: "#rrggbb, then Enter" })` with an `on("submit", ...)` calling `submitAccent` (the `ignoreInput` pattern, `main.js:53-57`).
   - Group "Panels", three rows with `segmented`: "Corners" `st-style-corners` (Square, Soft, Round; values `square|soft|round`), "Density" `st-style-density` (Compact, Default, Comfortable), "Header" `st-style-header` (Tile and subtitle = `tile`, Title only = `plain`). Values shown come from `styleOf(shared("style.settings"))` (imported from `./look.js`). Each pick runs `updateStyleSettings({<key>: v}, cx)`.
   - Group "Accent", one row "Accent colour" with `segmented` `st-style-accent` (Theme, Custom): Theme runs `setAccent(null, cx)`; Custom shows, beside it, a 16 px swatch of `t.accent` and a 120 px input framed like `main.js:524` holding `Input.new(this.accentInput)`. Custom is shown as chosen when `this.accentCustom` is true; `loadStyleSettings` sets it to true when `colors.accent` is a hex. Picking Custom sets `accentCustom = true` and keeps `accentInput` and `styleError`. Picking Theme sets `accentCustom = false`, clears `accentInput` and `styleError`, and removes `colors.accent`.
   - Footer: "Saved in data/style/settings.json. The accent is Herdr's own colour override (colors.accent in settings.json)."
   - Page switch: `: this.section === "style" ? this.styleTab(t)` inserted before the final `this.sessionsTab(t)` (`main.js:1048-1050`).
4. **Pure helpers in `dg-settings/mods/dg-settings/style.js`** (no imports, so node tests load it; the repo's pattern, e.g. `segment-rows.js`): `cleanStyle(raw)` → an object holding only valid `corners`, `density`, `header`; `isHex(s)` → `/^#[0-9a-f]{6}$/i`; `parseSettingsText(text)` → `{ ok: true, value: {} }` for empty text, `{ ok: true, value: obj }` for a JSON object, `{ ok: false }` for invalid JSON or a non-object; `withAccent(obj, hex)` → a new object, `colors.accent = hex` when `hex`, else `accent` removed and `colors` removed when it became empty; every other key kept.
5. **Seeding at start (dg-nav).** Only dg-settings writes `style.settings`, and it is an overlay that is not running at start. dg-nav (the rail, always shown) seeds it in `init` after the `checking()` return, the dg-changes pattern (`dg-changes/mods/dg-changes/main.js:242-243`): when `shared("style.settings") === undefined`, `cx.spawn` reads the style file (`JSON.parse((await readTextFile(...)) || "{}")` in `try`, nothing on error) and runs `setShared`. dg-nav imports `appHome`, `readTextFile` from `"herdr"` and `{ style }` from `./look.js` (not `WC`: dg-nav keeps its own constant, `main.js:16`). If dg-nav is not loaded, panels draw the defaults after a restart until the Style page is opened; dg-nav is part of every install (`./install.sh`).
6. **Rail top aligned.** The rail column becomes `.pb(8)` instead of `.py(8)`, and its first row `div().h(style().headerH)` instead of `h(40)`, logo unchanged (`herdr.png`, 22 px). The rail's top row and every look.js side panel header then share the top edge and the height at any density.
7. **Spaces header (dg-workspace-chrome).** The non-collapsed, non-footer branch of `render` (`main.js:50-55`) becomes `v_flex().size_full().bg(t.chrome).child(header(t, { icon: WC + "layers.svg", title: "Spaces", subtitle: `${spaces().length} spaces`, right: [iconButton(t, "search", WC + "search.svg", "Search", () => run("mod.open", { name: "picker" })), iconButton(t, "sidebar-toggle", WC + "sidebar.svg", "Collapse the side bar", toggleSidebar)] }).when(window()?.platform === "macos" && !window()?.fullscreen, (el) => el.pl(76)))`. The logo and "Herdr" text are removed (user decision 2). The collapsed row (`narrow()`, under 160 px, never reached with the rail's min 220) and the footer branch stay. `toggleSidebar` stays as is (plan-openbot-rail check #5). Imports: `spaces`, `checking` from `"herdr"`; `WC` (look.js already exports `WC`), `header`, `iconButton`, `style` from `./look.js`. `render` splits into `if (collapsed) { return <the current h_flex chain, unchanged> }` and the new `v_flex` branch above; the new branch passes `border: false`, like Explorer (the chips row under it draws the line).
8. **Brand block follows density.** The layout keeps `brand` at 46 px. In `render`, when `!checking()` and `find(layout(), "brand")?.size?.px` is a number different from `style().headerH`, dg-workspace-chrome runs `run("layout.resize", { id: "brand", px: style().headerH })`; the next render sees equal values and stops. Resizing a block persists in Herdr's layout state (`docs/research/views-spike.md`). Whether `layout.resize` applies to this non-resizable block is [UNVERIFIED], checked by Manual M2; if it does not, the header still sits at the top with the right height and only the brand's spare height shows below it in `chrome`.
9. **Copy test.** `dg-changes/tests/look-copies.test.js`: the loop list becomes `["dg-skills", "dg-inbox", "dg-prs", "dg-nav", "dg-workspace-chrome"]` (dg-settings and dg-spaces keep their own tests), the names list adds `"styleOf"` and `"style"`, and the header comment lists all seven holders.
10. **No per-panel override, no layout edit** (user decision 5). Branch `feat/openbot-top5`.

## Alternatives considered

- Each panel passes the style into look.js helpers: every call site in seven mods changes; reading `shared` inside look.js needs none.
- A separate `style.js` copied beside look.js in every holder: a second set of copies and tests for three numbers.
- Accent kept in the style file and applied in look.js: 78 direct `t.accent` uses in 22 files (rail bar, Tasks, Dashboard, ...) would keep the old colour; a half-recoloured app.
- Accent as a per-layout `colors` in `setup/main-folders.json`: changes the layout file and its copy for a personal choice; the layout docs say looks belong in settings.json when the layout leaves them unset (`AGENTS.md:223`).
- Brand height per density in the layout file: three layouts or a regenerated file for one setting.
- dg-tasks, dg-dashboard, dg-usage moved to look.js now: dg-tasks' header is being rewritten by plan-workflow-canvas; the two pages are not side panels.

## Non-goals

- Mods' own `.rounded(` calls and own headers (dg-tasks, dg-dashboard, dg-usage, dg-agents, dg-file-view, ...).
- Rail icon sizes (44x40) and the footer branch of dg-workspace-chrome.
- Font size or `zoom` (Herdr's native Look has zoom).
- New `preview.png` images.

## Risks

- Writing Herdr's settings file from a mod: `writeTextFile` with the old text fails instead of overwriting a concurrent change; Herdr's own Settings may rewrite the file, Manual M4 checks the accent survives a native settings change.
- `layout.resize` on `brand` [UNVERIFIED] (Decision 8, Manual M2).
- A custom accent keeps the theme's `accent_foreground`; a very light accent may read poorly on primary buttons (Manual M4 looks).
- Merge with plan-spaces-picker (look.js) and plan-rail-git-tabs (not written yet): Scope items 2 and 8.

## Rollback

Revert the commits of groups 1 and 2. Then delete `~/.config/herdr-app/data/style/settings.json` and remove `colors.accent` (or Theme on the Style page before reverting) from `~/.config/herdr-app/settings.json`; a leftover `style.settings` shared value is ignored by the old look.js.

## Context

- look.js today: `dg-changes/mods/dg-changes/look.js:6` ("No state, no herdr calls"), `:8-9` (imports), `:25-26` (tile radius 8/10), `:31-39` (header `h(46)`, tile 26/14), `:42-43` (iconButton 24, radius 6), `:55-59` (segmented radius 8/6, option `h(24)`), `:72-73` (pill `h(22)`), `:84-99` (meta, tag, statusLetter), `:104-110` (caption), `:125-128` (button `h = 26`, radius 7), `:141-143` (cardRow 9), `:148-149` (field `h(28)`, radius 7). Consumers: `dg-changes` (`main.js`, `history-view.js`, `search-view.js`), `dg-settings`, `dg-spaces`, `dg-prs`, `dg-inbox`, `dg-skills` `main.js` (`rg 'from "./look.js"'`, 2026-12-11).
- Copy tests: `dg-changes/tests/look-copies.test.js:5-16` (text compare and export regex, no runtime import), `dg-settings/tests/look-copy.test.mjs:6-9`, `dg-spaces/tests/look-copy.test.mjs:5-8`. No test imports look.js at runtime, so the new `herdr` import breaks none.
- Headers: `dg-workspace-chrome/mods/dg-workspace-chrome/main.js:50-55` (20 px `herdr.png`, "Herdr", search and toggle, `this.button` 26 px), `:17-26` (`toggleSidebar`); `dg-nav/mods/dg-nav/main.js:114-116` (rail `py(8)`, 40 px logo row, 22 px), `nav.js:14` (spaces item uses `mods/workspace-chrome/layers.svg`); `setup/main-folders.json:25-32` (rail 44 px), `:58-66` (brand 46 px, `window_drag`).
- Settings: `dg-settings/mods/dg-settings/main.js:25` (look.js import), `:28-37` (`SECTIONS`), `:53-57` (`ignoreInput`), `:82-90` (`openSection`), `:223-224` (`filesSettingsFile`), `:530-570` (`loadFilesSettings`, `updateFilesSettings`), `:647-675` (`page`, `group`, `row`), `:911-937` (`sidebarStylePicker`, `spacesTab`), `:1038-1050` (page switch).
- Shared settings readers seed when unset: `dg-changes/mods/dg-changes/main.js:242-243`, `dg-files/mods/dg-files/main.js:339-341`.
- Herdr: `~/.config/herdr-app/AGENTS.md:84` (settings.json live), `:223`, `:464-483` (layout look wins, `colors`), `:985` (`colors` in settings.json), `:1270` (render on shared change), `:1489` (`setShared` re-renders all).
- Consultants: none; the planner runs on the strong tier, which consults nobody. Explorers: 6, cheap tier; Decision facts re-read directly.

## Task detail

### T1 Shared look reads the style
1. Edit `dg-changes/mods/dg-changes/look.js` per Decision 1: the `herdr` import, `CORNERS`, `DENSITY`, `styleOf`, `style`, and every helper; update the doc comments that say "46 px", "26 px", "28 px", "22 px", "9 px radius" to "by default" wording. Keep the strings `o.menu(cx)`, `bg(o.dot)` and `Spaces (dg-spaces)`.
2. Copy it byte for byte: `for m in dg-skills dg-inbox dg-prs dg-settings dg-spaces dg-nav dg-workspace-chrome; do cp dg-changes/mods/dg-changes/look.js $m/mods/$m/look.js; done`.
3. `look-copies.test.js` per Decision 9.
4. `dg-changes/tests/look-style.test.js` (bun:test): `mock.module("gpui-kit", () => ({ div: () => null, svg: () => null }))`, `mock.module("gpui-base", () => ({ h_flex: () => null, v_flex: () => null }))`, `mock.module("herdr", () => ({ shared: (k) => store[k] }))`, then `await import("../mods/dg-changes/look.js")`. Cases in Tests.
5. `dg-changes/RECIPE.md`, the `- Shared look:` line: keep the sentence; append "Its corners and heights follow `shared("style.settings")` (Settings → Style): `styleOf` turns it into numbers; with no value it draws as before. Copies also live in dg-nav and dg-workspace-chrome."

### T2 Settings Style page
Decisions 2-4. Add `style.js` and its test; edit `main.js` (imports `cleanStyle, isHex, parseSettingsText, withAccent` from `./style.js` and `styleOf` added to the look.js import; `SECTIONS`; `init` input; `openSection`; the methods; the page switch). Never name a method `save`, `change`, `look`, `preview` or any other name in V2's forbidden list, and never write the lowercase text `settings()`. Docs: README `:5`, `:38` add Style to the page lists and one bullet "Style: Corners, Density, Header for every panel's shared look (`data/style/settings.json`, shared `style.settings`); Accent: Theme or a custom `#rrggbb`, written to Herdr's `settings.json` as `colors.accent`"; `:45` names `data/style/settings.json`. RECIPE `:3`, `:11` (section lists), `:23` (ids list adds `style`), `:26` (the Style file), `:41` (written keys add `style.settings`), plus one bullet for the Style page that names `colors.accent`.

### T3 Rail top and Spaces header
Decisions 5-8. dg-nav `main.js`: imports, the seeding in `init`, the rail top (`pb(8)`, `h(style().headerH)`). dg-workspace-chrome `main.js`: imports, the header branch, the brand resize. Docs: `dg-nav/RECIPE.md:7` (`8px top and bottom padding` → `8px bottom padding`) and `:9` (`**Logo** (header-height row, 46px by default, follows the Style page's density)`, keep `herdr.png`); `dg-workspace-chrome/README.md` and `RECIPE.md`: the header is look.js `header` with the layers tile, title "Spaces", subtitle "N spaces", search and collapse icon buttons; its height follows the Style page's density and the brand block is resized to it; remove every "logo" and `herdr.png` mention (`:3`, `:13`, `:54`, `:66`, `:80` of RECIPE; `:5`, `:51`, `:61` of README) and write neither word anywhere in these two files (V3 checks it; the rail's RECIPE describes the logo). `dg-workbench-layout/RECIPE.md:12`: `brand`, 46px by default (dg-workspace-chrome resizes it to the Style page's density).

## Tests

- T1 `dg-changes/tests/look-style.test.js`:
  - happy: `styleOf(undefined)` → corners `soft`, density `default`, header `tile`, `headerH` 46, `field` 28, `control` 24, `r(8)` 8, `r(9)` 9; `styleOf({density: "compact"})` → 38/24/20; `comfortable` → 52/32/28; `styleOf({corners: "square"}).r(8)` 0; `round` `r(8)` 12, `r(9)` 14; `styleOf({header: "plain"}).header` `plain`; `style()` reads the mocked `shared("style.settings")` and follows a change of it.
  - edge: unknown values (`corners: "x"`, `density: 3`, `header: null`) fall back to the defaults; `{corners: "toString"}` (a prototype key) falls back too.
  - `look-copies.test.js`: the seven copies identical; `styleOf` and `style` exported.
- T2 `dg-settings/tests/style.test.mjs` (node:test): `cleanStyle({corners: "round", density: "compact", header: "plain", x: 1})` keeps the three, drops `x`; `cleanStyle({corners: "bad"})` → `{}`; `cleanStyle(null)` → `{}`; `isHex("#A1b2C3")` true, `"ff8800"`, `"#fff"`, `""` false; `withAccent({font: "Geist"}, "#ff8800")` → `{font: "Geist", colors: {accent: "#ff8800"}}`; `withAccent({colors: {accent: "#111111", ansi1: "#222222"}}, null)` keeps `ansi1` only; `withAccent({colors: {accent: "#111111"}, zoom: 1}, null)` → `{zoom: 1}`; the input object is not mutated. `withAccent` returns the object unchanged apart from `colors.accent`, keeps other `colors` keys, and the page-level guard is checked by the `parseSettingsText` helper in `style.js` (returns `{ok:false}` for invalid or non-object text, `{ok:true,value:{}}` for empty). Existing dg-settings suite passes.
- T3: n/a for new unit tests: render and layout calls only; the dg-nav suite (40 tests) and `herdr-app check` of both mods run in V3, the live look in Manual M1-M5.

## Manual steps

Validated by build/tests only, NOT tested live. After the plan lands:
- M1: run `./install.sh` (links dg-nav and the rest) and restart Herdr. Ctrl+, opens Settings; the nav shows Style with a palette icon. Switch Corners between Square, Soft and Round: cards, buttons, chips and segmented controls in Changes, Inbox, PRs, Skills, Settings and Spaces change at once; Soft looks exactly as before.
- M2: Density Compact, then Comfortable: the rail's logo row, the Spaces header and the Changes, PRs and Inbox headers share the top edge and the height; the brand block shrinks or grows with no gap under the Spaces header (Decision 8). Restart Herdr: the choice is kept.
- M3: Header "Title only": every look.js header (Spaces, Changes, PRs, Inbox, Skills, Settings pages) shows the title without tile and subtitle; buttons on the right still work.
- M4: Accent Custom, type `#ff8800`, Enter: the rail's selection bar, tiles, Settings controls and terminal accents turn orange; `~/.config/herdr-app/settings.json` holds `"colors": {"accent": "#ff8800"}`. Type `ff8800`: the error line shows, nothing is written. Change a font in Native settings: the accent stays. Pick Theme: the colour returns and `colors.accent` is gone. Look at a primary button with a light accent such as `#ffff80`.
- M5: the Herdr logo shows once, at the top of the rail. The Spaces header shows the layers tile, "Spaces" and "N spaces"; Search opens the picker; the toggle collapses and reopens the side bar; dragging the window from the header still works; `herdr-app status` shows no errors.

## Todo

- [x] T1 look.js reads the style; copies and tests (V1)
- [x] T2 Settings Style page (V2, V4)
- [x] T3 rail top, Spaces header, docs (V3, V4)
- [ ] Manual M1-M5 (live)

## As built at close

- T3 deviation: the collapsed row of dg-workspace-chrome lost its logo child and dead `!collapsed` branches (V3 forbids `herdr.png` in that file); the macOS `pl(76)` rule applies only to the new header branch.
- T2 deviation: `parseSettingsText` added to `style.js` (Decision 4 updated at review); README/RECIPE wording of "writes no settings.json" changed to name `colors.accent`.
- T1: `styleOf` also accepts a non-object `raw`. No escalations; V1-V4 pass (V4: 332 pass, 0 fail).
- Manual M1-M5 not run: validated by build/tests only, NOT tested live.
Planner: strong/high, tokens 201738, explorers 6, follow-ups 0, consult 0, plan-review 0/10/5

## Baseline
```text
ed186f7f692cc36f8f93b4197cc9a0d1c4d5d85a
 M docs/tasks/plan-session-hibernate.spec.md
?? docs/tasks/archive/2026-12-remote-media-preview.md
?? docs/tasks/plan-rail-git-tabs.md
?? docs/tasks/plan-rail-style.md
?? docs/tasks/plan-workflow-canvas.md
```
